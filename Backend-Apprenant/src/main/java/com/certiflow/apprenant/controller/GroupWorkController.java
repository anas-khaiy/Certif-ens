package com.certiflow.apprenant.controller;

import com.certiflow.apprenant.service.GroupWorkService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/group-works")
@RequiredArgsConstructor
public class GroupWorkController {
    private final GroupWorkService service;

    @GetMapping("/course/{courseId}")
    public ResponseEntity<List<Map<String, Object>>> listForCourse(@PathVariable Long courseId, Authentication auth) {
        return ResponseEntity.ok(service.listForCourse(courseId, auth.getName()));
    }

    @GetMapping("/{id}/state")
    public ResponseEntity<Map<String, Object>> state(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(service.state(id, auth.getName()));
    }

    @PostMapping("/{id}/group")
    public ResponseEntity<Map<String, Object>> createGroup(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.createGroup(id, auth.getName(), body));
    }

    @PostMapping("/{id}/respond")
    public ResponseEntity<Map<String, Object>> respond(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.respond(id, auth.getName(), Boolean.TRUE.equals(body.get("accept"))));
    }

    @PostMapping("/{id}/invite")
    public ResponseEntity<Map<String, Object>> inviteMore(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.inviteMore(id, auth.getName(), body));
    }

    @PostMapping("/{id}/subject")
    public ResponseEntity<Map<String, Object>> chooseSubject(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.chooseSubject(id, auth.getName(), body));
    }
}
