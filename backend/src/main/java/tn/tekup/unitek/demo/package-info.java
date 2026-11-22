/** Development-only demo accounts (enabled by unitek.bootstrap.demo-data). Nothing depends on this module. */
@ApplicationModule(displayName = "Demo data", allowedDependencies = {"shared", "administration::api", "scolarite::api", "pedagogie::api"})
package tn.tekup.unitek.demo;

import org.springframework.modulith.ApplicationModule;
