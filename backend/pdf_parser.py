import fitz
import re


def pdf_to_markdown(pdf_bytes: bytes) -> str:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    markdown_parts = []

    for page_num in range(len(doc)):
        page = doc[page_num]
        markdown_parts.append(f"## 第 {page_num + 1} 页\n")

        blocks = page.get_text("dict", flags=fitz.TEXT_PRESERVE_WHITESPACE)["blocks"]

        for block in blocks:
            if block["type"] == 0:
                for line in block["lines"]:
                    line_text = ""
                    for span in line["spans"]:
                        text = span["text"].strip()
                        if not text:
                            continue
                        font_size = span["size"]
                        is_bold = "bold" in span["font"].lower()

                        if font_size >= 20:
                            text = f"# {text}"
                        elif font_size >= 16:
                            text = f"## {text}"
                        elif font_size >= 13:
                            text = f"### {text}"
                        elif is_bold:
                            text = f"**{text}**"

                        line_text += text + " "

                    cleaned = line_text.strip()
                    if cleaned:
                        markdown_parts.append(cleaned)
                markdown_parts.append("")

            elif block["type"] == 1:
                markdown_parts.append("*[图片]*\n")

        if page_num < len(doc) - 1:
            markdown_parts.append("---\n")

    doc.close()
    raw = "\n".join(markdown_parts)
    return _clean_markdown(raw)


def _clean_markdown(text: str) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r"---\s*\n\s*## ", "\n## ", text)
    return text.strip()
