package com.certiflow.formateur.repository;

import com.certiflow.formateur.model.GroupWorkGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GroupWorkGroupRepository extends JpaRepository<GroupWorkGroup, Long> {
    List<GroupWorkGroup> findByWorkId(Long workId);
    List<GroupWorkGroup> findByWorkIdAndCreatorId(Long workId, Long creatorId);
    void deleteByWorkId(Long workId);
}
