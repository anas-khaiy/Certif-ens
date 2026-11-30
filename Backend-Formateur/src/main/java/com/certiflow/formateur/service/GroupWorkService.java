package com.certiflow.formateur.service;

import com.certiflow.formateur.model.*;
import com.certiflow.formateur.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/** Travail collectif : gestion côté formateur (configuration, sujets, suivi des groupes, traçabilité). */
@Service
@RequiredArgsConstructor
public class GroupWorkService {
    private final GroupWorkRepository workRepo;
    private final GroupWorkSubjectRepository subjectRepo;
    private final GroupWorkGroupRepository groupRepo;
    private final GroupWorkMemberRepository memberRepo;
    private final GroupWorkEventRepository eventRepo;
    private final CourseRepository courseRepo;
    private final ApprenantRepository apprenantRepo;

    // ------------------------------------------------------------------ helpers
    private static Long toLong(Object o) {
        if (o instanceof Number) return ((Number) o).longValue();
        if (o instanceof String) {
            try { return Long.parseLong(((String) o).trim()); } catch (Exception e) { return null; }
        }
        return null;
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static Set<Long> parseIds(String csv) {
        Set<Long> ids = new LinkedHashSet<>();
        if (csv == null) return ids;
        for (String p : csv.split(",")) {
            Long id = toLong(p);
            if (id != null) ids.add(id);
        }
        return ids;
    }

    private static boolean isActive(GroupWorkMember m) {
        return "PENDING".equals(m.getStatus()) || "ACCEPTED".equals(m.getStatus());
    }

    private Course ownedCourse(Long courseId, String email) {
        Course c = courseRepo.findById(courseId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cours non trouvé"));
        String mail = email == null ? "" : email.trim();
        if (c.getEnseignant() == null || c.getEnseignant().getEmail() == null
                || !c.getEnseignant().getEmail().trim().equalsIgnoreCase(mail)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé");
        }
        return c;
    }

    private GroupWork ownedWork(Long workId, String email) {
        GroupWork w = workRepo.findById(workId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Travail collectif non trouvé"));
        ownedCourse(w.getCourseId(), email);
        return w;
    }

    private Map<Long, Apprenant> namesOf(Collection<Long> ids) {
        Map<Long, Apprenant> map = new HashMap<>();
        if (ids == null || ids.isEmpty()) return map;
        for (Apprenant a : apprenantRepo.findAllById(ids)) map.put(a.getId(), a);
        return map;
    }

    private static String fullName(Apprenant a) {
        return a == null ? "Apprenant inconnu" : ((a.getPrenom() == null ? "" : a.getPrenom()) + " " + (a.getNom() == null ? "" : a.getNom())).trim();
    }

    private Map<String, Object> subjectMap(GroupWorkSubject s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("title", s.getTitle());
        m.put("description", s.getDescription());
        m.put("status", s.getStatus());
        m.put("origin", s.getOrigin());
        m.put("proposedBy", s.getProposedBy());
        m.put("takenByGroupId", s.getTakenByGroupId());
        return m;
    }

    private Map<String, Object> workMap(GroupWork w) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", w.getId());
        m.put("courseId", w.getCourseId());
        m.put("title", w.getTitle());
        m.put("groupSize", w.getGroupSize() == null ? 2 : w.getGroupSize());
        m.put("active", Boolean.TRUE.equals(w.getActive()));
        m.put("allowLearnerSubjects", Boolean.TRUE.equals(w.getAllowLearnerSubjects()));
        m.put("participantIds", new ArrayList<>(parseIds(w.getParticipantIds())));
        m.put("subjects", subjectRepo.findByWorkIdOrderByOrderIndexAscIdAsc(w.getId()).stream()
                .map(this::subjectMap).collect(Collectors.toList()));
        return m;
    }

    private void log(Long workId, Long apprenantId, Long groupId, String type, String message) {
        eventRepo.save(GroupWorkEvent.builder().workId(workId).apprenantId(apprenantId).groupId(groupId)
                .eventType(type).message(message).createdAt(LocalDateTime.now()).build());
    }

    // ------------------------------------------------------------------ CRUD
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(Long courseId, String email) {
        ownedCourse(courseId, email);
        return workRepo.findByCourseIdOrderByIdAsc(courseId).stream().map(this::workMap).collect(Collectors.toList());
    }

    @Transactional
    public Map<String, Object> create(Long courseId, String email, Map<String, Object> body) {
        ownedCourse(courseId, email);
        GroupWork w = GroupWork.builder().courseId(courseId).createdAt(LocalDateTime.now()).build();
        return apply(w, body);
    }

    @Transactional
    public Map<String, Object> update(Long workId, String email, Map<String, Object> body) {
        GroupWork w = ownedWork(workId, email);
        workRepo.lockById(workId);
        return apply(w, body);
    }

    private Map<String, Object> apply(GroupWork w, Map<String, Object> body) {
        String title = str(body.get("title"));
        if (title.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom du travail est obligatoire");
        Long size = toLong(body.get("groupSize"));
        int groupSize = size == null ? 2 : (int) Math.max(1, Math.min(10, size));
        w.setTitle(title);
        w.setGroupSize(groupSize);
        w.setActive(Boolean.TRUE.equals(body.get("active")));
        w.setAllowLearnerSubjects(Boolean.TRUE.equals(body.get("allowLearnerSubjects")));
        if (body.get("participantIds") instanceof List<?>) {
            Set<Long> ids = new LinkedHashSet<>();
            for (Object o : (List<?>) body.get("participantIds")) {
                Long id = toLong(o);
                if (id != null) ids.add(id);
            }
            w.setParticipantIds(ids.stream().map(String::valueOf).collect(Collectors.joining(",")));
        } else if (w.getParticipantIds() == null) {
            w.setParticipantIds("");
        }
        w = workRepo.save(w);

        // Sujets définis par le formateur (les sujets proposés par les apprenants ne sont pas touchés)
        if (body.get("subjects") instanceof List<?>) {
            List<GroupWorkSubject> existing = subjectRepo.findByWorkIdOrderByOrderIndexAscIdAsc(w.getId());
            Map<Long, GroupWorkSubject> byId = new HashMap<>();
            for (GroupWorkSubject s : existing) byId.put(s.getId(), s);
            Set<Long> keep = new HashSet<>();
            int order = 0;
            for (Object o : (List<?>) body.get("subjects")) {
                if (!(o instanceof Map<?, ?>)) continue;
                Map<?, ?> sm = (Map<?, ?>) o;
                String t = str(sm.get("title"));
                if (t.isEmpty()) continue;
                Long sid = toLong(sm.get("id"));
                GroupWorkSubject s = sid != null ? byId.get(sid) : null;
                if (s == null) {
                    s = GroupWorkSubject.builder().workId(w.getId()).status("APPROVED").origin("FORMATEUR").build();
                }
                if ("FORMATEUR".equals(s.getOrigin())) {
                    s.setTitle(t);
                    s.setDescription(str(sm.get("description")));
                    s.setOrderIndex(order++);
                }
                s = subjectRepo.save(s);
                keep.add(s.getId());
            }
            for (GroupWorkSubject s : existing) {
                if ("FORMATEUR".equals(s.getOrigin()) && !keep.contains(s.getId()) && s.getTakenByGroupId() == null) {
                    subjectRepo.delete(s);
                }
            }
        }
        return workMap(w);
    }

    @Transactional
    public void delete(Long workId, String email) {
        ownedWork(workId, email);
        workRepo.lockById(workId);
        eventRepo.deleteByWorkId(workId);
        memberRepo.deleteByWorkId(workId);
        groupRepo.deleteByWorkId(workId);
        subjectRepo.deleteByWorkId(workId);
        workRepo.deleteById(workId);
    }

    // ------------------------------------------------------------------ suivi
    @Transactional(readOnly = true)
    public Map<String, Object> overview(Long workId, String email) {
        GroupWork w = ownedWork(workId, email);
        Set<Long> participants = parseIds(w.getParticipantIds());
        List<GroupWorkGroup> groups = groupRepo.findByWorkId(workId);
        List<GroupWorkMember> members = memberRepo.findByWorkId(workId);
        List<GroupWorkSubject> subjects = subjectRepo.findByWorkIdOrderByOrderIndexAscIdAsc(workId);
        List<GroupWorkEvent> events = eventRepo.findByWorkIdOrderByCreatedAtDescIdDesc(workId);

        Set<Long> allIds = new LinkedHashSet<>(participants);
        members.forEach(m -> allIds.add(m.getApprenantId()));
        events.forEach(e -> { if (e.getApprenantId() != null) allIds.add(e.getApprenantId()); });
        subjects.forEach(s -> { if (s.getProposedBy() != null) allIds.add(s.getProposedBy()); });
        Map<Long, Apprenant> names = namesOf(allIds);
        Map<Long, GroupWorkSubject> subjectById = new HashMap<>();
        subjects.forEach(s -> subjectById.put(s.getId(), s));

        List<Map<String, Object>> groupList = new ArrayList<>();
        int n = 1;
        for (GroupWorkGroup g : groups) {
            Map<String, Object> gm = new LinkedHashMap<>();
            gm.put("id", g.getId());
            gm.put("number", n++);
            gm.put("creatorId", g.getCreatorId());
            gm.put("creatorName", fullName(names.get(g.getCreatorId())));
            GroupWorkSubject s = g.getSubjectId() != null ? subjectById.get(g.getSubjectId()) : null;
            gm.put("subject", s == null ? null : subjectMap(s));
            List<Map<String, Object>> ml = new ArrayList<>();
            for (GroupWorkMember m : members) {
                if (!g.getId().equals(m.getGroupId())) continue;
                Apprenant a = names.get(m.getApprenantId());
                Map<String, Object> mm = new LinkedHashMap<>();
                mm.put("apprenantId", m.getApprenantId());
                mm.put("nom", a == null ? "" : a.getNom());
                mm.put("prenom", a == null ? "" : a.getPrenom());
                mm.put("status", m.getStatus());
                mm.put("creator", m.getApprenantId().equals(g.getCreatorId()));
                ml.add(mm);
            }
            gm.put("members", ml);
            groupList.add(gm);
        }

        Set<Long> busy = members.stream().filter(GroupWorkService::isActive).map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
        List<Map<String, Object>> unassigned = new ArrayList<>();
        for (Long id : participants) {
            if (busy.contains(id)) continue;
            Apprenant a = names.get(id);
            Map<String, Object> um = new LinkedHashMap<>();
            um.put("id", id);
            um.put("nom", a == null ? "" : a.getNom());
            um.put("prenom", a == null ? "" : a.getPrenom());
            um.put("email", a == null ? "" : a.getEmail());
            unassigned.add(um);
        }

        List<Map<String, Object>> proposals = new ArrayList<>();
        for (GroupWorkSubject s : subjects) {
            if ("LEARNER".equals(s.getOrigin()) && "PENDING".equals(s.getStatus())) {
                Map<String, Object> pm = subjectMap(s);
                pm.put("proposedByName", fullName(names.get(s.getProposedBy())));
                proposals.add(pm);
            }
        }

        List<Map<String, Object>> eventList = new ArrayList<>();
        for (GroupWorkEvent e : events) {
            Map<String, Object> em = new LinkedHashMap<>();
            em.put("id", e.getId());
            em.put("type", e.getEventType());
            em.put("message", e.getMessage());
            em.put("apprenantName", e.getApprenantId() == null ? "" : fullName(names.get(e.getApprenantId())));
            em.put("createdAt", e.getCreatedAt() == null ? null : e.getCreatedAt().toString());
            eventList.add(em);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("work", workMap(w));
        out.put("groups", groupList);
        out.put("unassigned", unassigned);
        out.put("proposals", proposals);
        out.put("events", eventList);
        return out;
    }

    @Transactional
    public Map<String, Object> reviewSubject(Long subjectId, boolean approve, String email) {
        GroupWorkSubject s = subjectRepo.findById(subjectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sujet non trouvé"));
        ownedWork(s.getWorkId(), email);
        workRepo.lockById(s.getWorkId());
        s = subjectRepo.findById(subjectId).get();
        if (!"LEARNER".equals(s.getOrigin()) || !"PENDING".equals(s.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce sujet n'est pas en attente de validation");
        }
        Long gid = s.getTakenByGroupId();
        if (approve) {
            s.setStatus("APPROVED");
            log(s.getWorkId(), s.getProposedBy(), gid, "SUBJECT_APPROVED", "Sujet proposé accepté par le formateur : « " + s.getTitle() + " »");
        } else {
            s.setStatus("REJECTED");
            s.setTakenByGroupId(null);
            if (gid != null) {
                groupRepo.findById(gid).ifPresent(g -> {
                    g.setSubjectId(null);
                    groupRepo.save(g);
                });
            }
            log(s.getWorkId(), s.getProposedBy(), gid, "SUBJECT_REJECTED", "Sujet proposé refusé par le formateur : « " + s.getTitle() + " »");
        }
        subjectRepo.save(s);
        return subjectMap(s);
    }
}
