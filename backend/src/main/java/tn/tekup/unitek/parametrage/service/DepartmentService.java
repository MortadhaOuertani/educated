package tn.tekup.unitek.parametrage.service;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.domain.Department;
import tn.tekup.unitek.parametrage.domain.DepartmentRepository;
import tn.tekup.unitek.shared.domain.LocalizedText;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** The teaching departments: a code (INFO) and a name (Informatique). */
@Service
@Transactional
public class DepartmentService {

    private final DepartmentRepository departments;

    public DepartmentService(DepartmentRepository departments) {
        this.departments = departments;
    }

    public Department create(String code, String name) {
        return save(new Department(), code, name);
    }

    public Department update(UUID id, String code, String name) {
        return save(departments.findById(id).orElseThrow(() -> new NotFoundException("Department", id)), code, name);
    }

    private Department save(Department department, String code, String name) {
        String trimmed = code.trim().toUpperCase();
        if (departments.findAllByCodeIgnoreCase(trimmed).stream()
                .anyMatch(d -> !d.getId().equals(department.getId()))) {
            throw new BusinessRuleException("department.codeTaken", "Un département porte déjà le code " + trimmed + ".");
        }
        department.setCode(trimmed);
        department.setName(LocalizedText.of(name.trim()));
        return departments.save(department);
    }
}
