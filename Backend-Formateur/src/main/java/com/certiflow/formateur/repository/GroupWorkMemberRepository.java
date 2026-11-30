package com.certiflow.formateur.repository;

import com.certiflow.formateur.model.GroupWorkMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GroupWorkMemberRepository extends JpaRepository<GroupWorkMember, Long> {
    List<GroupWorkMember> findByWorkId(Long workId);
    List<GroupWorkMember> findByWorkIdAndApprenantId(Long workId, Long apprenantId);
    void deleteByWorkId(Long workId);
}
