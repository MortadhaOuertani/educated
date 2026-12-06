package tn.tekup.unitek.communication.service;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.safety.Safelist;

/**
 * The formatted text of a message or an actualité, as the editor of the portals writes it: bold, italic, underline,
 * colour and size (font), lists, paragraphs and links. Anything else (scripts, styles, events, other tags) is dropped
 * before it is stored, and links only keep http, https and mailto.
 */
public final class RichText {

    private static final Safelist ALLOWED = Safelist.basic()
            .addTags("font", "span", "div", "s", "strike", "h3", "h4")
            .addAttributes("font", "color", "size")
            .addAttributes("a", "target")
            .removeProtocols("a", "href", "ftp")
            .addEnforcedAttribute("a", "rel", "noopener noreferrer");

    private static final Document.OutputSettings OUTPUT = new Document.OutputSettings().prettyPrint(false);

    private RichText() {
    }

    /** The text, cleaned; a text written before the editor (no tag) keeps its line breaks. */
    public static String clean(String html) {
        if (html == null) {
            return null;
        }
        String source = html.contains("<") ? html : html.replace("\r\n", "\n").replace("\n", "<br>");
        return Jsoup.clean(source, "", ALLOWED, OUTPUT);
    }

    /** The words only, for notifications, SMS and the line under a subject. */
    public static String plain(String html) {
        if (html == null) {
            return "";
        }
        if (!html.contains("<")) {
            return html.strip();
        }
        Document doc = Jsoup.parse(html.replaceAll("(?i)<br\\s*/?>|</p>|</div>|</li>", "$0 "));
        return doc.text().strip();
    }
}
