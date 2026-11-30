package com.certiflow.apprenant.repository;

import com.certiflow.apprenant.model.GroupWork;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface GroupWorkRepository extends JpaRepository<GroupWork, Long> {
    List<GroupWork> findByCourseIdOrderByIdAsc(Long courseId);

    /** Verrou en écriture : sérialise les actions concurrentes sur un même travail (premier qui choisit un sujet le garde). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from GroupWork w where w.id = :id")
    Optional<GroupWork> lockById(@Param("id") Long id);
}
