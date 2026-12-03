package tn.tekup.unitek.communication.service;

import java.time.Duration;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import tn.tekup.unitek.shared.files.FileStorage;
import tn.tekup.unitek.shared.files.StoredFile;

/** Files joined to messages and actualités: images, videos and documents, 50 MB at most. */
@Service
public class CommunicationFiles {

    public record FileView(UUID id, String name, long size, String contentType) {
    }

    private static final Set<String> TYPES = new HashSet<>(FileStorage.DOCUMENT_TYPES);

    static {
        TYPES.addAll(FileStorage.IMAGE_TYPES);
        TYPES.addAll(Set.of("video/mp4", "video/quicktime", "video/webm"));
    }

    private final FileStorage storage;

    public CommunicationFiles(FileStorage storage) {
        this.storage = storage;
    }

    public FileView upload(MultipartFile file) {
        return view(storage.store(file, FileStorage.MAX_MATERIAL_BYTES, TYPES));
    }

    public FileView view(UUID fileId) {
        StoredFile f = storage.get(fileId);
        return new FileView(f.getId(), f.getOriginalName(), f.getSizeBytes() == null ? 0 : f.getSizeBytes(),
                f.getContentType());
    }

    /** A short-lived link; the caller has checked the user may see the file. */
    public String link(UUID fileId) {
        return storage.downloadUrl(fileId, Duration.ofMinutes(10));
    }
}
