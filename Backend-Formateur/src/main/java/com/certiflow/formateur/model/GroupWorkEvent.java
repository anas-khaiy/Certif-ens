package com.certiflow.formateur.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "group_work_events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupWorkEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "work_id", nullable = false)
    private Long workId;

    @Column(name = "apprenant_id")
    private Long apprenantId;

    @Column(name = "group_id")
    private Long groupId;

    /** GROUP_CREATED | INVITED | ACCEPTED | REFUSED | SUBJECT_CHOSEN | SUBJECT_PROPOSED | SUBJECT_APPROVED | SUBJECT_REJECTED */
    @Column(name = "event_type")
    private String eventType;

    @Column(columnDefinition = "TEXT")
    private String message;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
