package com.certiflow.formateur.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "group_works")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupWork {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "course_id", nullable = false)
    private Long courseId;

    private String title;

    @Column(name = "group_size")
    private Integer groupSize;

    private Boolean active;

    /** true = les apprenants peuvent proposer leurs propres sujets (validation par le formateur) */
    @Column(name = "allow_learner_subjects")
    private Boolean allowLearnerSubjects;

    /** identifiants des apprenants concernés, séparés par des virgules */
    @Column(name = "participant_ids", columnDefinition = "TEXT")
    private String participantIds;

    @Column(name = "created_at")
    private LocalDateTime createdAt;
}
