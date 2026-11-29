package tn.tekup.unitek.vieetablissement.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CanteenMenuRepository extends JpaRepository<CanteenMenu, UUID>, JpaSpecificationExecutor<CanteenMenu> {

    List<CanteenMenu> findAllByMenuDateBetweenOrderByMenuDateAscMealTypeAsc(LocalDate from, LocalDate to);

    boolean existsByMenuDateAndMealType(LocalDate menuDate, MealType mealType);
}
