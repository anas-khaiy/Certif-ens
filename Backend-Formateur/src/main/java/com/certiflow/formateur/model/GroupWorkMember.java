package com.certiflow.formateur.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "group_work_members")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupWorkMember {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "group_id", nullable = false)
    private Long groupId;

    @Column(name = "work_id", nullable = false)
    private Long workId;

    @Column(name = "apprenant_id", nullable = false)
    private Long apprenantId;

    /** PENDING (invité) | ACCEPTED | REFUSED */
    private String status;

    @Column(name = "responded_at")
    private LocalDateTime respondedAt;
}
