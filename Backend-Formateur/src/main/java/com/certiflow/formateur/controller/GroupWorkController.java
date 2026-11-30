package com.certiflow.formateur.controller;

import com.certiflow.formateur.service.GroupWorkService;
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
    public ResponseEntity<List<Map<String, Object>>> list(@PathVariable Long courseId, Authentication auth) {
        return ResponseEntity.ok(service.list(courseId, auth.getName()));
    }

    @PostMapping("/course/{courseId}")
    public ResponseEntity<Map<String, Object>> create(@PathVariable Long courseId, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.create(courseId, auth.getName(), body));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> update(@PathVariable Long id, @RequestBody Map<String, Object> body, Authentication auth) {
        return ResponseEntity.ok(service.update(id, auth.getName(), body));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Authentication auth) {
        service.delete(id, auth.getName());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/overview")
    public ResponseEntity<Map<String, Object>> overview(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(service.overview(id, auth.getName()));
    }

    @PostMapping("/subjects/{subjectId}/approve")
    public ResponseEntity<Map<String, Object>> approve(@PathVariable Long subjectId, Authentication auth) {
        return ResponseEntity.ok(service.reviewSubject(subjectId, true, auth.getName()));
    }

    @PostMapping("/subjects/{subjectId}/reject")
    public ResponseEntity<Map<String, Object>> reject(@PathVariable Long subjectId, Authentication auth) {
        return ResponseEntity.ok(service.reviewSubject(subjectId, false, auth.getName()));
    }
}
