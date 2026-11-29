package tn.tekup.unitek.shared.domain;

/** A record the back office can put out of use and back (hidden from the forms, kept where it is used). */
public interface Activable {

    boolean isActive();

    void setActive(boolean active);
}
