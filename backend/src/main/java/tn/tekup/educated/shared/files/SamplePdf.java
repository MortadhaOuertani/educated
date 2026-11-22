package tn.tekup.educated.shared.files;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** A one-page PDF with a line of text, used by the demo data for course materials and internship reports. */
public final class SamplePdf {

    private SamplePdf() {
    }

    /** Builds the PDF bytes. Only plain ASCII text is written on the page. */
    public static byte[] withText(String text) {
        String safe = text.replaceAll("[^A-Za-z0-9 .,:'-]", " ").replace("(", " ").replace(")", " ");
        String stream = "BT /F1 18 Tf 72 760 Td (" + safe + ") Tj ET";
        List<String> objects = List.of(
                "<< /Type /Catalog /Pages 2 0 R >>",
                "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R"
                        + " /Resources << /Font << /F1 5 0 R >> >> >>",
                "<< /Length " + stream.length() + " >>\nstream\n" + stream + "\nendstream",
                "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
        StringBuilder pdf = new StringBuilder("%PDF-1.4\n");
        List<Integer> offsets = new ArrayList<>();
        for (int i = 0; i < objects.size(); i++) {
            offsets.add(pdf.length());
            pdf.append(i + 1).append(" 0 obj\n").append(objects.get(i)).append("\nendobj\n");
        }
        int xref = pdf.length();
        pdf.append("xref\n0 ").append(objects.size() + 1).append("\n0000000000 65535 f \n");
        for (int offset : offsets) {
            pdf.append("%010d 00000 n \n".formatted(offset));
        }
        pdf.append("trailer\n<< /Size ").append(objects.size() + 1).append(" /Root 1 0 R >>\nstartxref\n")
                .append(xref).append("\n%%EOF\n");
        return pdf.toString().getBytes(StandardCharsets.US_ASCII);
    }

    /** Stores a sample PDF and returns the file id. */
    public static UUID store(FileStorage storage, String fileName, String text) {
        byte[] bytes = withText(text);
        return storage.store(new ByteArrayInputStream(bytes), bytes.length, fileName, "application/pdf");
    }
}
