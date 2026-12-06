package tn.tekup.unitek.shared.web;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.From;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/**
 * A list request: {@code page}, {@code size} (100 at most), {@code sort=key,asc|desc}, {@code q} (searched in the
 * list's text fields) and one parameter per filter, all from the query string. Each list declares the keys it
 * accepts and the entity field behind each ({@code levelId -> studyLevel.id}); any other parameter is ignored, so a
 * client cannot sort or filter on a field the list does not offer.
 *
 * <p>Without {@code page}, a list answers every row (drop-down options); with it, a {@link PageResponse}.
 */
public final class ListQuery {

    public static final int MAX_SIZE = 100;

    private final Map<String, String> params;

    private ListQuery(Map<String, String> params) {
        this.params = params;
    }

    public static ListQuery of(Map<String, String> params) {
        return new ListQuery(params);
    }

    /** Sets a filter whatever the request says (a list that only ever shows some rows). */
    public ListQuery with(String key, String value) {
        Map<String, String> copy = new java.util.HashMap<>(params);
        copy.put(key, value);
        return new ListQuery(copy);
    }

    /** For lists too long to send whole (students, requests): the first page when none is asked. */
    public static ListQuery paged(Map<String, String> params) {
        Map<String, String> copy = new java.util.HashMap<>(params);
        copy.putIfAbsent("page", "0");
        return new ListQuery(copy);
    }

    /** What a list offers: filter keys and their fields, the fields searched by {@code q}, the default order. */
    public record Shape(Map<String, String> filters, List<String> searched, Sort defaultSort) {
    }

    /** Answers the list: every matching row, or the requested page of them, mapped to its DTO. */
    public <E, D> Object answer(JpaSpecificationExecutor<E> repository, Shape shape, Function<E, D> mapper) {
        return answer(repository, shape, mapper, null);
    }

    /** The same, with a filter of the list's own that the generic keys cannot say (a sub-query, an "or"). */
    public <E, D> Object answer(JpaSpecificationExecutor<E> repository, Shape shape, Function<E, D> mapper,
            Specification<E> extra) {
        Specification<E> spec = extra == null ? specification(shape) : this.<E>specification(shape).and(extra);
        Sort sort = sort(shape);
        String page = params.get("page");
        if (page == null || page.isBlank()) {
            return repository.findAll(spec, sort).stream().map(mapper).toList();
        }
        int size = Math.clamp(intParam("size", 25), 1, MAX_SIZE);
        return PageResponse.of(repository.findAll(spec, PageRequest.of(Math.max(intParam("page", 0), 0), size, sort)),
                mapper);
    }

    <E> Specification<E> specification(Shape shape) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            shape.filters().forEach((key, field) -> {
                String value = params.get(key);
                if (value != null && !value.isBlank()) {
                    predicates.add(matches(cb, path(root, field), value.trim()));
                }
                // A range on a date or number: <key>From and <key>To, both included.
                String from = params.get(key + "From");
                String to = params.get(key + "To");
                if (from != null && !from.isBlank()) {
                    predicates.add(bound(cb, path(root, field), from.trim(), false));
                }
                if (to != null && !to.isBlank()) {
                    predicates.add(bound(cb, path(root, field), to.trim(), true));
                }
            });
            String q = params.getOrDefault("q", params.get("search"));
            if (q != null && !q.isBlank() && !shape.searched().isEmpty()) {
                // Each word of the search must be found in one of the searched fields.
                for (String word : q.trim().toLowerCase(Locale.ROOT).split("\\s+")) {
                    predicates.add(cb.or(shape.searched().stream()
                            .map(field -> cb.like(cb.lower(path(root, field).as(String.class)), "%" + escape(word) + "%", '\\'))
                            .toArray(Predicate[]::new)));
                }
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    Sort sort(Shape shape) {
        String sort = params.get("sort");
        if (sort == null || sort.isBlank()) {
            return shape.defaultSort();
        }
        String[] parts = sort.split(",");
        String field = shape.filters().get(parts[0].trim());
        if (field == null) {
            return shape.defaultSort();
        }
        boolean desc = parts.length > 1 && parts[1].trim().equalsIgnoreCase("desc");
        return Sort.by(desc ? Sort.Direction.DESC : Sort.Direction.ASC, field).and(shape.defaultSort());
    }

    /** Text contains (any case); an enum, id, yes/no, number or date equals. */
    private static Predicate matches(CriteriaBuilder cb, Path<?> path, String value) {
        Class<?> type = path.getJavaType();
        try {
            if (type == String.class) {
                return cb.like(cb.lower(path.as(String.class)), "%" + escape(value.toLowerCase(Locale.ROOT)) + "%", '\\');
            }
            if (type.isEnum()) {
                return cb.equal(path, enumValue(type, value));
            }
            if (type == UUID.class) {
                return cb.equal(path, UUID.fromString(value));
            }
            if (type == Boolean.class || type == boolean.class) {
                return cb.equal(path, Boolean.parseBoolean(value));
            }
            if (type == Integer.class || type == int.class) {
                return cb.equal(path, Integer.valueOf(value));
            }
            if (type == Long.class || type == long.class) {
                return cb.equal(path, Long.valueOf(value));
            }
            if (type == BigDecimal.class) {
                return cb.equal(path, new BigDecimal(value));
            }
            if (type == LocalDate.class) {
                return cb.equal(path, LocalDate.parse(value.length() > 10 ? value.substring(0, 10) : value));
            }
        } catch (IllegalArgumentException | java.time.DateTimeException e) {
            // A value that cannot be of the field's type matches nothing.
            return cb.disjunction();
        }
        return cb.equal(path.as(String.class), value);
    }

    /** One end of a range; a moment (Instant, date-time) compared to a day covers that whole day. */
    @SuppressWarnings({"unchecked", "rawtypes"})
    private static Predicate bound(CriteriaBuilder cb, Path<?> path, String value, boolean upper) {
        Class<?> type = path.getJavaType();
        try {
            String day = value.length() > 10 ? value.substring(0, 10) : value;
            Comparable limit;
            boolean exclusive = false;
            if (type == LocalDate.class) {
                limit = LocalDate.parse(day);
            } else if (type == java.time.Instant.class || type == java.time.LocalDateTime.class) {
                LocalDate date = upper ? LocalDate.parse(day).plusDays(1) : LocalDate.parse(day);
                exclusive = upper;
                limit = type == java.time.Instant.class
                        ? date.atStartOfDay(java.time.ZoneId.systemDefault()).toInstant() : date.atStartOfDay();
            } else if (type == Integer.class || type == int.class) {
                limit = Integer.valueOf(value);
            } else if (type == Long.class || type == long.class) {
                limit = Long.valueOf(value);
            } else if (type == BigDecimal.class) {
                limit = new BigDecimal(value);
            } else {
                return cb.conjunction();
            }
            Path<Comparable> p = (Path<Comparable>) path;
            if (!upper) {
                return cb.greaterThanOrEqualTo(p, limit);
            }
            return exclusive ? cb.lessThan(p, limit) : cb.lessThanOrEqualTo(p, limit);
        } catch (IllegalArgumentException | java.time.DateTimeException e) {
            return cb.disjunction();
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static Object enumValue(Class<?> type, String value) {
        return Enum.valueOf((Class<Enum>) type, value);
    }

    /** The field's path; links on the way are left-joined (and joined once) so a missing link keeps its row. */
    private static Path<?> path(Root<?> root, String field) {
        String[] parts = field.split("\\.");
        From<?, ?> from = root;
        for (int i = 0; i < parts.length - 1; i++) {
            String part = parts[i];
            From<?, ?> current = from;
            from = current.getJoins().stream()
                    .filter(j -> j.getAttribute().getName().equals(part) && j.getJoinType() == JoinType.LEFT)
                    .<From<?, ?>>map(j -> j)
                    .findFirst()
                    .orElseGet(() -> current.join(part, JoinType.LEFT));
        }
        return from.get(parts[parts.length - 1]);
    }

    private static String escape(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private int intParam(String name, int fallback) {
        try {
            return Integer.parseInt(params.getOrDefault(name, String.valueOf(fallback)));
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
