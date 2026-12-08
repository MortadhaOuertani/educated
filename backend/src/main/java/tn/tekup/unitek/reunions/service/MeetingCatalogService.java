package tn.tekup.unitek.reunions.service;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.reunions.domain.MeetingCategory;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.MeetingTypeRepository;
import tn.tekup.unitek.reunions.domain.RaaTag;
import tn.tekup.unitek.reunions.domain.RaaTagRepository;
import tn.tekup.unitek.reunions.domain.StructuralProject;
import tn.tekup.unitek.reunions.domain.StructuralProjectRepository;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** The lists the meetings use: types of meeting (extensible), structural projects and RAA tags. */
@Service
@Transactional
public class MeetingCatalogService {

    public record TypeData(String code, String label, MeetingCategory category, String frequencyHint,
            String participantsHint, Integer retentionYears, boolean active) {
    }

    public record ProjectData(String code, String name, String description, UUID ownerUserId, boolean active) {
    }

    public record TagData(String label, String description, boolean active) {
    }

    private final MeetingTypeRepository types;
    private final StructuralProjectRepository projects;
    private final RaaTagRepository tags;

    MeetingCatalogService(MeetingTypeRepository types, StructuralProjectRepository projects, RaaTagRepository tags) {
        this.types = types;
        this.projects = projects;
        this.tags = tags;
    }

    public MeetingType saveType(UUID id, TypeData data) {
        MeetingType t = id == null ? new MeetingType()
                : types.findById(id).orElseThrow(() -> new NotFoundException("MeetingType", id));
        String code = required(data.code(), "Indiquez le code du type.").toUpperCase();
        if (types.findAllByCodeIgnoreCase(code).stream().anyMatch(o -> !o.getId().equals(t.getId()))) {
            throw new BusinessRuleException("meetingType.codeTaken", "Un type porte déjà le code " + code + ".");
        }
        if (data.retentionYears() != null && data.retentionYears() < 1) {
            throw new BusinessRuleException("meetingType.retention", "La durée de conservation est d'au moins 1 an.");
        }
        t.setCode(code);
        t.setLabel(required(data.label(), "Indiquez l'intitulé du type."));
        t.setCategory(data.category() == null ? MeetingCategory.OTHER : data.category());
        t.setFrequencyHint(MeetingService.trim(data.frequencyHint()));
        t.setParticipantsHint(MeetingService.trim(data.participantsHint()));
        t.setRetentionYears(data.retentionYears());
        t.setActive(data.active());
        return types.save(t);
    }

    public StructuralProject saveProject(UUID id, ProjectData data) {
        StructuralProject p = id == null ? new StructuralProject()
                : projects.findById(id).orElseThrow(() -> new NotFoundException("StructuralProject", id));
        String code = required(data.code(), "Indiquez le code du projet.").toUpperCase();
        if (projects.findAllByCodeIgnoreCase(code).stream().anyMatch(o -> !o.getId().equals(p.getId()))) {
            throw new BusinessRuleException("project.codeTaken", "Un projet porte déjà le code " + code + ".");
        }
        p.setCode(code);
        p.setName(required(data.name(), "Indiquez le nom du projet."));
        p.setDescription(MeetingService.trim(data.description()));
        p.setOwnerUserId(data.ownerUserId());
        p.setActive(data.active());
        return projects.save(p);
    }

    public RaaTag saveTag(UUID id, TagData data) {
        RaaTag t = id == null ? new RaaTag() : tags.findById(id).orElseThrow(() -> new NotFoundException("RaaTag", id));
        String label = required(data.label(), "Indiquez le libellé du tag.");
        if (tags.findAllByLabelIgnoreCase(label).stream().anyMatch(o -> !o.getId().equals(t.getId()))) {
            throw new BusinessRuleException("raaTag.labelTaken", "Ce tag existe déjà.");
        }
        t.setLabel(label);
        t.setDescription(MeetingService.trim(data.description()));
        t.setActive(data.active());
        return tags.save(t);
    }

    private static String required(String text, String message) {
        if (MeetingService.blank(text)) {
            throw new BusinessRuleException("reunions.required", message);
        }
        return text.trim();
    }
}
