package com.certiflow.apprenant.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "group_work_subjects")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupWorkSubject {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "work_id", nullable = false)
    private Long workId;

    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    /** APPROVED | PENDING | REJECTED */
    private String status;

    /** FORMATEUR | LEARNER */
    private String origin;

    @Column(name = "proposed_by")
    private Long proposedBy;

    /** groupe qui a pris ce sujet (null = encore disponible) */
    @Column(name = "taken_by_group_id")
    private Long takenByGroupId;

    @Column(name = "order_index")
    private Integer orderIndex;
}
