package tn.tekup.unitek.communication.api;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.api.AccountDirectory;
import tn.tekup.unitek.communication.service.ContactService;
import tn.tekup.unitek.communication.service.RecipientDirectory;
import tn.tekup.unitek.communication.service.RecipientDirectory.Mode;
import tn.tekup.unitek.shared.security.CurrentUser;

/**
 * The people of a meeting (réunions module): what the participant picker's choices stand for, their names and
 * e-mail addresses. The picker itself is GET /api/me/recipients?mode=meeting.
 */
@Service
@Transactional(readOnly = true)
public class MeetingPeople {

    /** A person reached by a choice: account, name, what they do, and "adm", "ens" or "etu". */
    public record Person(UUID userId, String name, String detail, String role) {
    }

    private final RecipientDirectory directory;
    private final ContactService contacts;
    private final AccountDirectory accounts;

    MeetingPeople(RecipientDirectory directory, ContactService contacts, AccountDirectory accounts) {
        this.directory = directory;
        this.contacts = contacts;
        this.accounts = accounts;
    }

    /**
     * The people the chosen groups and persons stand for, each once (people without an account are left out).
     * Refuses a choice the organiser may not make.
     */
    public List<Person> resolve(CurrentUser organiser, Collection<String> keys) {
        RecipientDirectory.Catalogue catalogue = directory.catalogue(organiser);
        catalogue.check(keys, Mode.MEETING);
        List<Person> people = new ArrayList<>();
        for (String key : catalogue.members(keys)) {
            RecipientDirectory.Person p = catalogue.person(key);
            if (p != null && p.userId() != null && people.stream().noneMatch(x -> x.userId().equals(p.userId()))) {
                people.add(new Person(p.userId(), p.name(), p.detail(), p.role()));
            }
        }
        return people;
    }

    public String nameOf(UUID userId) {
        return contacts.nameOf(userId);
    }

    /** "adm", "ens" or "etu". */
    public String roleOf(UUID userId) {
        return directory.roleOf(userId);
    }

    public Optional<String> emailOf(UUID userId) {
        return accounts.emailOf(userId);
    }
}
