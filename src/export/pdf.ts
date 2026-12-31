/** Minimal one-page PDF with a JPEG floor plan and a short text block. */

function pdf_escape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function latin1(text: string): string {
  return text
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss')
    .replace(/²/g, '2')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7e]/g, '?');
}

export function jpeg_pdf(
  jpeg: Uint8Array,
  img_w: number,
  img_h: number,
  title: string,
  lines: string[],
): Blob {
  const page_w = 595;
  const page_h = 842;
  const margin = 36;
  const max_w = page_w - margin * 2;
  const max_h = 520;
  const scale = Math.min(max_w / img_w, max_h / img_h);
  const draw_w = img_w * scale;
  const draw_h = img_h * scale;
  const img_x = (page_w - draw_w) / 2;
  const img_y = page_h - margin - 28 - draw_h;

  const text_ops = [
    'BT',
    '/F1 16 Tf',
    `36 ${page_h - 42} Td`,
    `(${pdf_escape(latin1(title))}) Tj`,
    '0 -18 Td',
    '/F1 10 Tf',
    ...lines.flatMap((line, i) => [i === 0 ? '' : '0 -13 Td', `(${pdf_escape(latin1(line))}) Tj`]),
    'ET',
  ]
    .filter(Boolean)
    .join('\n');

  const content = `${text_ops}\nq\n${draw_w.toFixed(2)} 0 0 ${draw_h.toFixed(2)} ${img_x.toFixed(2)} ${img_y.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const encoder = new TextEncoder();
  const content_bytes = encoder.encode(content);

  const objects: Uint8Array[] = [];
  const add = (body: string | Uint8Array) => {
    objects.push(typeof body === 'string' ? encoder.encode(body) : body);
  };

  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  add(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page_w} ${page_h}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im0 6 0 R >> >> >>`,
  );
  add(`<< /Length ${content_bytes.length} >>\nstream\n${content}endstream`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const img_header = encoder.encode(
    `<< /Type /XObject /Subtype /Image /Width ${img_w} /Height ${img_h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  const img_footer = encoder.encode('\nendstream');
  const img_obj = new Uint8Array(img_header.length + jpeg.length + img_footer.length);
  img_obj.set(img_header, 0);
  img_obj.set(jpeg, img_header.length);
  img_obj.set(img_footer, img_header.length + jpeg.length);
  objects.push(img_obj);

  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  const offsets = [0];
  let pos = chunks[0].length;
  objects.forEach((obj, i) => {
    offsets.push(pos);
    const head = encoder.encode(`${i + 1} 0 obj\n`);
    const tail = encoder.encode('\nendobj\n');
    chunks.push(head, obj, tail);
    pos += head.length + obj.length + tail.length;
  });
  const xref_pos = pos;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref_pos}\n%%EOF\n`;
  chunks.push(encoder.encode(xref));

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return new Blob([out], { type: 'application/pdf' });
}

export function canvas_jpeg(canvas: HTMLCanvasElement, quality = 0.86): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('jpeg failed'));
          return;
        }
        void blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)));
      },
      'image/jpeg',
      quality,
    );
  });
}
