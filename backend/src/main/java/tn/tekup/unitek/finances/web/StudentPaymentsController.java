package tn.tekup.unitek.finances.web;

import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.finances.service.FeeService;
import tn.tekup.unitek.finances.service.PaymentService;
import tn.tekup.unitek.finances.web.FinanceViews.PaymentDto;
import tn.tekup.unitek.finances.web.FinanceViews.StudentAccountDto;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUserProvider;

/** Student portal "Paiements": the student's own fees, installments and receipts. */
@Tag(name = "Portal (student) - Payments", description = "Student payments and installments")
@RestController
class StudentPaymentsController {

    private final CurrentUserProvider currentUserProvider;
    private final FeeService fees;
    private final PaymentService payments;
    private final FinanceViews views;

    StudentPaymentsController(CurrentUserProvider currentUserProvider, FeeService fees, PaymentService payments,
            FinanceViews views) {
        this.currentUserProvider = currentUserProvider;
        this.fees = fees;
        this.payments = payments;
        this.views = views;
    }

    @GetMapping("/api/student/payments")
    @Transactional(readOnly = true)
    StudentAccountDto myAccount() {
        UUID studentId = currentUserProvider.requirePerson(PersonType.STUDENT);
        return new StudentAccountDto(fees.plansOf(studentId).stream().map(views::plan).toList(),
                payments.paymentsOf(studentId).stream().map(PaymentDto::from).toList());
    }
}
