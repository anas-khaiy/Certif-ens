package com.certiflow.apprenant.service;

import com.certiflow.apprenant.model.Apprenant;
import com.certiflow.apprenant.model.GroupWork;
import com.certiflow.apprenant.model.GroupWorkEvent;
import com.certiflow.apprenant.model.GroupWorkGroup;
import com.certiflow.apprenant.model.GroupWorkMember;
import com.certiflow.apprenant.model.GroupWorkSubject;
import com.certiflow.apprenant.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Travail collectif côté apprenant : choix des camarades et du sujet, réponse aux invitations.
 * Toutes les opérations qui modifient un travail prennent un verrou en écriture sur ce travail :
 * le premier apprenant qui choisit un sujet le garde, et personne ne peut être pris dans deux groupes.
 */
@Service
@RequiredArgsConstructor
public class GroupWorkService {
    private final GroupWorkRepository workRepo;
    private final GroupWorkSubjectRepository subjectRepo;
    private final GroupWorkGroupRepository groupRepo;
    private final GroupWorkMemberRepository memberRepo;
    private final GroupWorkEventRepository eventRepo;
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

    private static String fullName(Apprenant a) {
        return a == null ? "Apprenant inconnu" : ((a.getPrenom() == null ? "" : a.getPrenom()) + " " + (a.getNom() == null ? "" : a.getNom())).trim();
    }

    private Apprenant me(String email) {
        return apprenantRepo.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Apprenant non trouvé"));
    }

    private Map<Long, Apprenant> namesOf(Collection<Long> ids) {
        Map<Long, Apprenant> map = new HashMap<>();
        if (ids == null || ids.isEmpty()) return map;
        for (Apprenant a : apprenantRepo.findAllById(ids)) map.put(a.getId(), a);
        return map;
    }

    private GroupWork participantWork(Long workId, Apprenant me) {
        GroupWork w = workRepo.findById(workId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Travail collectif non trouvé"));
        if (!Boolean.TRUE.equals(w.getActive()) || !parseIds(w.getParticipantIds()).contains(me.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce travail collectif n'est pas disponible pour vous");
        }
        return w;
    }

    private GroupWork lockedParticipantWork(Long workId, Apprenant me) {
        GroupWork w = workRepo.lockById(workId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Travail collectif non trouvé"));
        if (!Boolean.TRUE.equals(w.getActive()) || !parseIds(w.getParticipantIds()).contains(me.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce travail collectif n'est pas disponible pour vous");
        }
        return w;
    }

    private void log(Long workId, Long apprenantId, Long groupId, String type, String message) {
        eventRepo.save(GroupWorkEvent.builder().workId(workId).apprenantId(apprenantId).groupId(groupId)
                .eventType(type).message(message).createdAt(LocalDateTime.now()).build());
    }

    private Set<Long> busyIds(Long workId) {
        return memberRepo.findByWorkId(workId).stream().filter(GroupWorkService::isActive)
                .map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
    }

    private Map<String, Object> subjectMap(GroupWorkSubject s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("title", s.getTitle());
        m.put("description", s.getDescription());
        m.put("status", s.getStatus());
        return m;
    }

    // ------------------------------------------------------------------ lecture
    /** Travaux collectifs actifs d'un cours qui concernent l'apprenant connecté. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listForCourse(Long courseId, String email) {
        Apprenant me = me(email);
        List<Map<String, Object>> out = new ArrayList<>();
        for (GroupWork w : workRepo.findByCourseIdOrderByIdAsc(courseId)) {
            if (!Boolean.TRUE.equals(w.getActive()) || !parseIds(w.getParticipantIds()).contains(me.getId())) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", w.getId());
            m.put("title", w.getTitle());
            m.put("groupSize", w.getGroupSize() == null ? 2 : w.getGroupSize());
            m.put("allowLearnerSubjects", Boolean.TRUE.equals(w.getAllowLearnerSubjects()));
            Optional<GroupWorkMember> active = memberRepo.findByWorkIdAndApprenantId(w.getId(), me.getId()).stream().filter(GroupWorkService::isActive).findFirst();
            m.put("myStatus", active.map(a -> "PENDING".equals(a.getStatus()) ? "INVITED" : "IN_GROUP").orElse("FREE"));
            out.add(m);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> state(Long workId, String email) {
        Apprenant me = me(email);
        GroupWork w = participantWork(workId, me);
        Set<Long> participants = parseIds(w.getParticipantIds());
        List<GroupWorkMember> allMembers = memberRepo.findByWorkId(workId);
        List<GroupWorkGroup> groups = groupRepo.findByWorkId(workId);
        List<GroupWorkSubject> subjects = subjectRepo.findByWorkIdOrderByOrderIndexAscIdAsc(workId);

        Optional<GroupWorkMember> mine = allMembers.stream()
                .filter(m -> m.getApprenantId().equals(me.getId()) && isActive(m)).findFirst();
        boolean hasCreated = groups.stream().anyMatch(g -> me.getId().equals(g.getCreatorId()));
        String status = mine.isPresent() ? ("PENDING".equals(mine.get().getStatus()) ? "INVITED" : "IN_GROUP") : "FREE";

        Set<Long> allIds = new LinkedHashSet<>(participants);
        allMembers.forEach(m -> allIds.add(m.getApprenantId()));
        Map<Long, Apprenant> names = namesOf(allIds);
        Map<Long, GroupWorkSubject> subjectById = new HashMap<>();
        subjects.forEach(s -> subjectById.put(s.getId(), s));

        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> wm = new LinkedHashMap<>();
        wm.put("id", w.getId());
        wm.put("title", w.getTitle());
        wm.put("groupSize", w.getGroupSize() == null ? 2 : w.getGroupSize());
        wm.put("allowLearnerSubjects", Boolean.TRUE.equals(w.getAllowLearnerSubjects()));
        out.put("work", wm);

        Map<String, Object> meMap = new LinkedHashMap<>();
        meMap.put("id", me.getId());
        meMap.put("nom", me.getNom());
        meMap.put("prenom", me.getPrenom());
        out.put("me", meMap);
        out.put("status", status);
        out.put("hasCreatedGroup", hasCreated);

        // Mon groupe (ou le groupe qui m'a invité)
        Map<String, Object> gm = null;
        boolean needsSubject = false;
        boolean canInvite = false;
        Long myGid = null;
        if (mine.isPresent()) {
            Long gid = mine.get().getGroupId();
            for (GroupWorkGroup g : groups) {
                if (!g.getId().equals(gid)) continue;
                gm = new LinkedHashMap<>();
                gm.put("id", g.getId());
                gm.put("creatorId", g.getCreatorId());
                gm.put("creatorName", fullName(names.get(g.getCreatorId())));
                GroupWorkSubject s = g.getSubjectId() != null ? subjectById.get(g.getSubjectId()) : null;
                gm.put("subject", s == null ? null : subjectMap(s));
                List<Map<String, Object>> ml = new ArrayList<>();
                for (GroupWorkMember m : allMembers) {
                    if (!gid.equals(m.getGroupId()) || !isActive(m)) continue;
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
                needsSubject = s == null && me.getId().equals(g.getCreatorId());
                // Le créateur dont des invités ont refusé peut inviter d'autres apprenants (sans limite de tentatives)
                int slotsLeft = Math.max(0, (w.getGroupSize() == null ? 1 : w.getGroupSize()) - ml.size());
                canInvite = me.getId().equals(g.getCreatorId()) && slotsLeft > 0;
                gm.put("slotsLeft", slotsLeft);
                gm.put("canInvite", canInvite);
                myGid = gid;
                break;
            }
        }
        out.put("myGroup", gm);
        out.put("needsSubject", needsSubject);

        // Camarades disponibles : concernés par le travail, sans groupe (ou qui ont refusé)
        List<Map<String, Object>> available = new ArrayList<>();
        if ("FREE".equals(status) && !hasCreated) {
            Set<Long> busy = allMembers.stream().filter(GroupWorkService::isActive).map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
            for (Long id : participants) {
                if (id.equals(me.getId()) || busy.contains(id)) continue;
                Apprenant a = names.get(id);
                if (a == null) continue;
                Map<String, Object> am = new LinkedHashMap<>();
                am.put("id", id);
                am.put("nom", a.getNom());
                am.put("prenom", a.getPrenom());
                available.add(am);
            }
            available.sort(Comparator.comparing((Map<String, Object> m) -> (str(m.get("nom")) + " " + str(m.get("prenom"))).toLowerCase()));
        }
        out.put("availableLearners", available);

        // Candidats à inviter par le créateur du groupe : libres, et qui n'ont pas déjà refusé ce groupe
        List<Map<String, Object>> inviteCandidates = new ArrayList<>();
        if (canInvite && myGid != null) {
            final Long gidFinal = myGid;
            Set<Long> busyNow = allMembers.stream().filter(GroupWorkService::isActive).map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
            Set<Long> refusedHere = allMembers.stream().filter(x -> gidFinal.equals(x.getGroupId()) && "REFUSED".equals(x.getStatus()))
                    .map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
            for (Long id : participants) {
                if (id.equals(me.getId()) || busyNow.contains(id) || refusedHere.contains(id)) continue;
                Apprenant a = names.get(id);
                if (a == null) continue;
                Map<String, Object> im = new LinkedHashMap<>();
                im.put("id", id);
                im.put("nom", a.getNom());
                im.put("prenom", a.getPrenom());
                inviteCandidates.add(im);
            }
            inviteCandidates.sort(Comparator.comparing((Map<String, Object> m) -> (str(m.get("nom")) + " " + str(m.get("prenom"))).toLowerCase()));
        }
        out.put("inviteCandidates", inviteCandidates);

        // Sujets restants (validés et pas encore pris) + liste complète pour le bouton « détails »
        List<Map<String, Object>> remaining = new ArrayList<>();
        List<Map<String, Object>> all = new ArrayList<>();
        for (GroupWorkSubject s : subjects) {
            if ("REJECTED".equals(s.getStatus())) continue;
            if ("PENDING".equals(s.getStatus()) && !(me.getId().equals(s.getProposedBy()))) continue; // proposition d'un autre : pas encore visible
            boolean taken = s.getTakenByGroupId() != null;
            Map<String, Object> sm = subjectMap(s);
            sm.put("taken", taken);
            all.add(sm);
            if ("APPROVED".equals(s.getStatus()) && !taken) remaining.add(subjectMap(s));
        }
        out.put("availableSubjects", remaining);
        out.put("allSubjects", all);
        return out;
    }

    // ------------------------------------------------------------------ actions
    @Transactional
    public Map<String, Object> createGroup(Long workId, String email, Map<String, Object> body) {
        Apprenant me = me(email);
        GroupWork w = lockedParticipantWork(workId, me);

        boolean hasActive = memberRepo.findByWorkIdAndApprenantId(workId, me.getId()).stream().anyMatch(GroupWorkService::isActive);
        boolean created = !groupRepo.findByWorkIdAndCreatorId(workId, me.getId()).isEmpty();
        if (hasActive) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vous faites déjà partie d'un groupe");
        if (created) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vous avez déjà formé votre groupe : cette opération n'est possible qu'une seule fois");

        Set<Long> participants = parseIds(w.getParticipantIds());
        Set<Long> mates = new LinkedHashSet<>();
        if (body.get("memberIds") instanceof List<?>) {
            for (Object o : (List<?>) body.get("memberIds")) {
                Long id = toLong(o);
                if (id != null && !id.equals(me.getId())) mates.add(id);
            }
        }
        int max = w.getGroupSize() == null ? 1 : w.getGroupSize();
        if (mates.size() > max - 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un groupe contient au maximum " + max + " apprenant(s)");
        }
        Set<Long> busy = busyIds(workId);
        Map<Long, Apprenant> names = namesOf(mates);
        for (Long id : mates) {
            if (!participants.contains(id)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un des apprenants choisis n'est pas concerné par ce travail");
            }
            if (busy.contains(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, fullName(names.get(id)) + " est déjà affecté à un groupe");
            }
        }

        Long subjectId = toLong(body.get("subjectId"));
        Map<?, ?> proposed = body.get("proposed") instanceof Map<?, ?> ? (Map<?, ?>) body.get("proposed") : null;
        if (subjectId == null && proposed == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisissez un sujet");
        }

        GroupWorkGroup g = groupRepo.save(GroupWorkGroup.builder().workId(workId).creatorId(me.getId()).createdAt(LocalDateTime.now()).build());
        memberRepo.save(GroupWorkMember.builder().groupId(g.getId()).workId(workId).apprenantId(me.getId())
                .status("ACCEPTED").respondedAt(LocalDateTime.now()).build());
        String mateNames = mates.stream().map(id -> fullName(names.get(id))).collect(Collectors.joining(", "));
        log(workId, me.getId(), g.getId(), "GROUP_CREATED", fullName(me) + " a formé un groupe" + (mates.isEmpty() ? " (seul)" : " avec : " + mateNames));
        for (Long id : mates) {
            memberRepo.save(GroupWorkMember.builder().groupId(g.getId()).workId(workId).apprenantId(id).status("PENDING").build());
            log(workId, id, g.getId(), "INVITED", fullName(names.get(id)) + " a été invité(e) par " + fullName(me));
        }

        attachSubject(w, g, me, subjectId, proposed);
        return state(workId, email);
    }

    @Transactional
    public Map<String, Object> respond(Long workId, String email, boolean accept) {
        Apprenant me = me(email);
        GroupWork w = lockedParticipantWork(workId, me);
        GroupWorkMember m = memberRepo.findByWorkIdAndApprenantId(workId, me.getId()).stream()
                .filter(x -> "PENDING".equals(x.getStatus())).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Aucune invitation en attente"));
        GroupWorkGroup g = groupRepo.findById(m.getGroupId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe non trouvé"));

        List<GroupWorkMember> groupMembers = memberRepo.findByWorkId(workId).stream()
                .filter(x -> g.getId().equals(x.getGroupId()) && isActive(x)).collect(Collectors.toList());
        Set<Long> ids = groupMembers.stream().map(GroupWorkMember::getApprenantId).collect(Collectors.toSet());
        Map<Long, Apprenant> names = namesOf(ids);
        String others = groupMembers.stream().filter(x -> !x.getApprenantId().equals(me.getId()))
                .map(x -> fullName(names.get(x.getApprenantId()))).collect(Collectors.joining(", "));

        m.setStatus(accept ? "ACCEPTED" : "REFUSED");
        m.setRespondedAt(LocalDateTime.now());
        memberRepo.save(m);
        if (accept) {
            log(w.getId(), me.getId(), g.getId(), "ACCEPTED", fullName(me) + " a accepté de rejoindre le groupe de " + fullName(names.get(g.getCreatorId())) + (others.isEmpty() ? "" : " (avec : " + others + ")"));
        } else {
            log(w.getId(), me.getId(), g.getId(), "REFUSED", fullName(me) + " a refusé de rejoindre le groupe de " + fullName(names.get(g.getCreatorId())) + (others.isEmpty() ? "" : " (avec : " + others + ")"));
        }
        return state(workId, email);
    }

    /** Le créateur d'un groupe invite d'autres apprenants quand des invités ont refusé : pas de limite de tentatives. */
    @Transactional
    public Map<String, Object> inviteMore(Long workId, String email, Map<String, Object> body) {
        Apprenant me = me(email);
        GroupWork w = lockedParticipantWork(workId, me);
        GroupWorkGroup g = groupRepo.findByWorkIdAndCreatorId(workId, me.getId()).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le créateur du groupe peut inviter d'autres apprenants"));
        List<GroupWorkMember> all = memberRepo.findByWorkId(workId);
        long activeInGroup = all.stream().filter(x -> g.getId().equals(x.getGroupId()) && isActive(x)).count();
        Set<Long> mates = new LinkedHashSet<>();
        if (body.get("memberIds") instanceof List<?>) {
            for (Object o : (List<?>) body.get("memberIds")) {
                Long id = toLong(o);
                if (id != null && !id.equals(me.getId())) mates.add(id);
            }
        }
        if (mates.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisissez au moins un apprenant");
        int max = w.getGroupSize() == null ? 1 : w.getGroupSize();
        if (activeInGroup + mates.size() > max) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Il reste " + Math.max(0, max - activeInGroup) + " place(s) dans votre groupe");
        }
        Set<Long> participants = parseIds(w.getParticipantIds());
        Set<Long> busy = busyIds(workId);
        Map<Long, Apprenant> names = namesOf(mates);
        for (Long id : mates) {
            if (!participants.contains(id)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un des apprenants choisis n'est pas concerné par ce travail");
            }
            if (busy.contains(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, fullName(names.get(id)) + " est déjà affecté à un groupe");
            }
        }
        for (Long id : mates) {
            memberRepo.save(GroupWorkMember.builder().groupId(g.getId()).workId(workId).apprenantId(id).status("PENDING").build());
            log(workId, id, g.getId(), "INVITED", fullName(names.get(id)) + " a été invité(e) par " + fullName(me) + " (nouvelle invitation)");
        }
        return state(workId, email);
    }

    /** Le créateur d'un groupe sans sujet (proposition refusée) en choisit un autre ou en propose un nouveau. */
    @Transactional
    public Map<String, Object> chooseSubject(Long workId, String email, Map<String, Object> body) {
        Apprenant me = me(email);
        GroupWork w = lockedParticipantWork(workId, me);
        GroupWorkGroup g = groupRepo.findByWorkIdAndCreatorId(workId, me.getId()).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le créateur du groupe peut choisir le sujet"));
        if (g.getSubjectId() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Votre groupe a déjà un sujet");
        }
        Long subjectId = toLong(body.get("subjectId"));
        Map<?, ?> proposed = body.get("proposed") instanceof Map<?, ?> ? (Map<?, ?>) body.get("proposed") : null;
        if (subjectId == null && proposed == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choisissez un sujet");
        }
        attachSubject(w, g, me, subjectId, proposed);
        return state(workId, email);
    }

    private void attachSubject(GroupWork w, GroupWorkGroup g, Apprenant me, Long subjectId, Map<?, ?> proposed) {
        GroupWorkSubject s;
        if (subjectId != null) {
            s = subjectRepo.findById(subjectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sujet non trouvé"));
            if (!w.getId().equals(s.getWorkId()) || !"APPROVED".equals(s.getStatus())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce sujet n'est pas disponible");
            }
            if (s.getTakenByGroupId() != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce sujet vient d'être choisi par un autre groupe");
            }
            s.setTakenByGroupId(g.getId());
            s = subjectRepo.save(s);
            log(w.getId(), me.getId(), g.getId(), "SUBJECT_CHOSEN", fullName(me) + " a choisi le sujet : « " + s.getTitle() + " »");
        } else {
            if (!Boolean.TRUE.equals(w.getAllowLearnerSubjects())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Les apprenants ne peuvent pas proposer de sujet pour ce travail");
            }
            String title = str(proposed.get("title"));
            if (title.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom du sujet proposé est obligatoire");
            }
            s = subjectRepo.save(GroupWorkSubject.builder().workId(w.getId()).title(title).description(str(proposed.get("description")))
                    .status("PENDING").origin("LEARNER").proposedBy(me.getId()).takenByGroupId(g.getId()).orderIndex(10000).build());
            log(w.getId(), me.getId(), g.getId(), "SUBJECT_PROPOSED", fullName(me) + " a proposé un sujet (en attente de validation) : « " + s.getTitle() + " »");
        }
        g.setSubjectId(s.getId());
        groupRepo.save(g);
    }
}
