package com.certiflow.apprenant.repository;

import com.certiflow.apprenant.model.GroupWorkEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GroupWorkEventRepository extends JpaRepository<GroupWorkEvent, Long> {
    List<GroupWorkEvent> findByWorkIdOrderByCreatedAtDescIdDesc(Long workId);
    void deleteByWorkId(Long workId);
}
