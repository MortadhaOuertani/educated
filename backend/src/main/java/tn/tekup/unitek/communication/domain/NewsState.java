package tn.tekup.unitek.communication.domain;

/** Where a news item stands on a given day: not published, published but not yet shown, shown, or past its end. */
public enum NewsState {
    DRAFT, SCHEDULED, LIVE, EXPIRED
}
