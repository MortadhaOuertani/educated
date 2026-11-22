package tn.tekup.unitek;

import org.springframework.boot.SpringApplication;

public class TestUnitekBackendApplication {

	public static void main(String[] args) {
		SpringApplication.from(UnitekBackendApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
