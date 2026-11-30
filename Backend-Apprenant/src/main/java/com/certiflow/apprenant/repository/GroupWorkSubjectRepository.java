package com.certiflow.apprenant.repository;

import com.certiflow.apprenant.model.GroupWorkSubject;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GroupWorkSubjectRepository extends JpaRepository<GroupWorkSubject, Long> {
    List<GroupWorkSubject> findByWorkIdOrderByOrderIndexAscIdAsc(Long workId);
    void deleteByWorkId(Long workId);
}
