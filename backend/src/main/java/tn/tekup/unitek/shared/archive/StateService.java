package tn.tekup.unitek.shared.archive;

import jakarta.persistence.EntityManager;
import jakarta.persistence.metamodel.EntityType;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.domain.Activable;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/** Activates and deactivates any {@link Activable}, and runs the other state changes the modules declare. */
@Service
@Transactional
public class StateService {

    private final EntityManager em;
    private final List<StateAction> actions;
    private final AuditLogger audit;

    StateService(EntityManager em, List<StateAction> actions, AuditLogger audit) {
        this.em = em;
        this.actions = actions;
        this.audit = audit;
    }

    public void apply(String type, UUID id, String action) {
        if (action.equals("ACTIVATE") || action.equals("DEACTIVATE")) {
            activable(type, id).setActive(action.equals("ACTIVATE"));
        } else {
            actions.stream().filter(a -> a.type().equals(type) && a.actions().contains(action)).findFirst()
                    .orElseThrow(() -> notAllowed()).apply(id, action);
        }
        audit.record("states", action, type, id, null);
    }

    private Activable activable(String type, UUID id) {
        Class<?> javaType = em.getMetamodel().getEntities().stream().filter(e -> e.getName().equals(type))
                .map(EntityType::getJavaType).filter(Activable.class::isAssignableFrom).findFirst()
                .orElseThrow(() -> notAllowed());
        Object entity = em.find(javaType, id);
        if (entity == null) {
            throw new NotFoundException(type, id);
        }
        return (Activable) entity;
    }

    private static BusinessRuleException notAllowed() {
        return new BusinessRuleException("state.notAllowed", "This kind of object has no such action.");
    }
}
