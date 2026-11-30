import JSZip from 'jszip';

export interface ParsedQuestion {
  q_id: number;
  content: string;
  options: string[];
  correct_answer: string;
  detected_by: string; // Giải thích hệ thống nhận diện đáp án đúng bằng cách nào
}

interface FormattedSegment {
  text: string;
  isHighlighted: boolean;
}

interface ParsedParagraph {
  text: string;
  segments: FormattedSegment[];
  cellShaded: boolean;
}

/**
 * Bộ phân tích file Word (.docx) thông minh:
 * Đọc trực tiếp word/document.xml để nhận diện:
 * 1. Câu hỏi (Câu 1:, 1., 1), ...)
 * 2. Các đáp án A, B, C, D (kể cả khi viết chung 1 dòng hay nhiều dòng, hoặc nằm trong bảng)
 * 3. Đáp án ĐÚNG dựa trên: In đậm (<w:b/>), Đổ màu chữ (<w:color/>), Tô nền/Highlight (<w:highlight/>, <w:shd/>), Gạch chân (<w:u/>), hoặc dấu *
 */
export async function parseWordExamFile(file: File): Promise<ParsedQuestion[]> {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXmlFile = zip.file('word/document.xml');

  if (!docXmlFile) {
    throw new Error('File Word không hợp lệ (không tìm thấy word/document.xml).');
  }

  const xmlText = await docXmlFile.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

  const paragraphs: ParsedParagraph[] = [];
  const pNodes = Array.from(xmlDoc.getElementsByTagName('w:p'));

  for (const p of pNodes) {
    // Kiểm tra xem đoạn văn có nằm trong ô bảng được đổ màu nền (<w:tcPr><w:shd>) không
    let cellShaded = false;
    let parent = p.parentElement;
    while (parent) {
      if (parent.tagName === 'w:tc') {
        const tcPr = parent.getElementsByTagName('w:tcPr')[0];
        if (tcPr) {
          const shd = tcPr.getElementsByTagName('w:shd')[0];
          const fill = shd?.getAttribute('w:fill');
          if (fill && fill !== 'auto' && fill.toUpperCase() !== 'FFFFFF') {
            cellShaded = true;
          }
        }
        break;
      }
      parent = parent.parentElement;
    }

    const runs = Array.from(p.getElementsByTagName('w:r'));
    const segments: FormattedSegment[] = [];
    let fullText = '';

    for (const r of runs) {
      const tNodes = Array.from(r.getElementsByTagName('w:t'));
      const runText = tNodes.map((t) => t.textContent || '').join('');
      if (!runText) continue;

      const rPr = r.getElementsByTagName('w:rPr')[0];
      let isHighlighted = cellShaded;

      if (rPr && !isHighlighted) {
        // 1. Kiểm tra In đậm (<w:b/>)
        const bNode = rPr.getElementsByTagName('w:b')[0];
        const bVal = bNode?.getAttribute('w:val');
        const isBold = !!bNode && bVal !== '0' && bVal !== 'false';

        // 2. Kiểm tra Đổ màu chữ (<w:color w:val="..."/>)
        const colorNode = rPr.getElementsByTagName('w:color')[0];
        const colorVal = colorNode?.getAttribute('w:val')?.toUpperCase();
        const hasColor = !!colorVal && colorVal !== 'AUTO' && colorVal !== '000000' && colorVal !== '000';

        // 3. Kiểm tra Tô nền / Highlight (<w:highlight/> hoặc <w:shd/>)
        const hlNode = rPr.getElementsByTagName('w:highlight')[0];
        const shdNode = rPr.getElementsByTagName('w:shd')[0];
        const shdFill = shdNode?.getAttribute('w:fill')?.toUpperCase();
        const hasBg = !!hlNode || (!!shdFill && shdFill !== 'AUTO' && shdFill !== 'FFFFFF');

        // 4. Kiểm tra Gạch chân (<w:u/>)
        const uNode = rPr.getElementsByTagName('w:u')[0];
        const uVal = uNode?.getAttribute('w:val');
        const hasUnderline = !!uNode && uVal !== 'none';

        isHighlighted = isBold || hasColor || hasBg || hasUnderline;
      }

      fullText += runText;
      segments.push({ text: runText, isHighlighted });
    }

    const trimmed = fullText.trim();
    if (trimmed) {
      paragraphs.push({ text: trimmed, segments, cellShaded });
    }
  }

  // Gom nhóm thành các câu hỏi
  const questions: ParsedQuestion[] = [];
  let currentQ: {
    content: string;
    options: { letter: string; text: string; isCorrect: boolean; reason: string }[];
  } | null = null;

  const qStartRegex = /^(?:Câu|Bài)?\s*(\d+)\s*[:.)\-]\s*(.+)/i;
  const optRegex = /^(\*)?\s*([A-D])\s*[.)\-:]\s*(.+)/i;
  const inlineAnsRegex = /^(?:Đáp\s*án|ĐA)\s*[:\-]?\s*([A-D])/i;

  const flushQuestion = () => {
    if (!currentQ || currentQ.options.length < 2) return;
    const correctOpt = currentQ.options.find((o) => o.isCorrect);
    questions.push({
      q_id: questions.length + 1,
      content: currentQ.content.trim(),
      options: currentQ.options.map((o) => `${o.letter}. ${o.text.trim()}`),
      correct_answer: correctOpt ? correctOpt.letter : 'A',
      detected_by: correctOpt ? correctOpt.reason : 'Mặc định (chưa thấy tô đậm/màu)',
    });
  };

  for (const p of paragraphs) {
    const text = p.text;

    // Kiểm tra dòng "Đáp án: B"
    const ansMatch = text.match(inlineAnsRegex);
    if (ansMatch && currentQ) {
      const letter = ansMatch[1].toUpperCase();
      currentQ.options.forEach((o) => {
        if (o.letter === letter) {
          o.isCorrect = true;
          o.reason = 'Từ dòng Đáp án';
        }
      });
      continue;
    }

    // Kiểm tra xem có nhiều đáp án nằm trên cùng 1 dòng không (VD: "A. ... B. ... C. ... D. ...")
    const multiOpts = text.split(/(?=\b[A-D]\s*[.)])/g).map((s) => s.trim()).filter(Boolean);
    if (multiOpts.length >= 2 && optRegex.test(multiOpts[0])) {
      if (!currentQ) continue;
      for (const part of multiOpts) {
        const m = part.match(optRegex);
        if (m) {
          const hasStar = !!m[1];
          const letter = m[2].toUpperCase();
          const optText = m[3];
          const segMatch = p.segments.some((s) => s.isHighlighted && s.text.includes(letter));
          currentQ.options.push({
            letter,
            text: optText,
            isCorrect: hasStar || segMatch || p.cellShaded,
            reason: hasStar ? 'Dấu *' : p.cellShaded ? 'Đổ màu ô' : segMatch ? 'In đậm / Đổ màu' : '',
          });
        }
      }
      continue;
    }

    // Kiểm tra dòng đáp án đơn lẻ: "A. Nội dung..."
    const optMatch = text.match(optRegex);
    if (optMatch && currentQ) {
      const hasStar = !!optMatch[1];
      const letter = optMatch[2].toUpperCase();
      const optText = optMatch[3];
      const highlightedChars = p.segments.filter((s) => s.isHighlighted).map((s) => s.text).join('').trim();
      const isFormattedCorrect = p.cellShaded || highlightedChars.length >= 1;

      currentQ.options.push({
        letter,
        text: optText,
        isCorrect: hasStar || isFormattedCorrect,
        reason: hasStar ? 'Ký hiệu *' : p.cellShaded ? 'Đổ màu ô' : isFormattedCorrect ? 'In đậm / Đổ màu' : '',
      });
      continue;
    }

    // Kiểm tra bắt đầu câu hỏi mới
    const qMatch = text.match(qStartRegex);
    if (qMatch) {
      flushQuestion();
      currentQ = {
        content: qMatch[2],
        options: [],
      };
      continue;
    }

    // Nếu chưa có câu hỏi nào hoặc câu hiện tại đã có đáp án mà gặp dòng mới -> bắt đầu câu mới
    if (!currentQ || currentQ.options.length > 0) {
      flushQuestion();
      currentQ = {
        content: text,
        options: [],
      };
    } else {
      currentQ.content += ' ' + text;
    }
  }

  flushQuestion();
  return questions;
}
