interface BarcodeLabel {
  name: string;
  barcode: string;
  bars: readonly boolean[];
}

export function downloadBarcodeLabel(name: string, barcode: string, bars: readonly boolean[]): void {
  downloadLabels([{ name, barcode, bars }], `barcode-${barcode}.pdf`, 288, 108, 1);
}

export function downloadBarcodeList(labels: readonly BarcodeLabel[]): void {
  if (!labels.length) return;
  downloadLabels(labels, 'generated-barcodes.pdf', 595, 842, 14, 2);
}

function drawLabel(
  context: CanvasRenderingContext2D,
  label: BarcodeLabel,
  left: number,
  top: number,
  width: number,
  height: number,
  compact: boolean,
): void {
  const moduleWidth = compact ? 2 : 5;
  const barcodeX = left + (compact ? 35 : 65);
  const barcodeWidth = label.bars.length * moduleWidth;
  const barcodeCenter = barcodeX + (barcodeWidth || 95 * moduleWidth) / 2;
  label.bars.forEach((bar, index) => {
    if (bar) context.fillRect(barcodeX + index * moduleWidth, top + height * 0.15, moduleWidth, height * 0.48);
  });

  context.font = compact ? '20px monospace' : '36px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label.barcode, barcodeCenter, top + height * (label.bars.length ? 0.8 : 0.5), 95 * moduleWidth);
  context.font = compact ? '600 24px sans-serif' : '600 52px sans-serif';
  context.textAlign = 'left';
  const nameOffset = compact ? 250 : 610;
  const rightPadding = compact ? 35 : 65;
  context.fillText(label.name, left + nameOffset, top + height / 2, width - nameOffset - rightPadding);
}

function downloadLabels(
  labels: readonly BarcodeLabel[],
  filename: string,
  pageWidth: number,
  pageHeight: number,
  rowsPerPage: number,
  columns = 1,
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = Math.round(canvas.width * pageHeight / pageWidth);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Barcode label rendering is unavailable.');

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', ''];
  const pages: string[] = [];
  const rowHeight = canvas.height / rowsPerPage;
  const columnWidth = canvas.width / columns;
  const labelsPerPage = rowsPerPage * columns;
  const drawing = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Label Do Q`;
  for (let start = 0; start < labels.length; start += labelsPerPage) {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    labels.slice(start, start + labelsPerPage).forEach((label, index) => {
      const left = (index % columns) * columnWidth;
      const top = Math.floor(index / columns) * rowHeight;
      drawLabel(context, label, left, top, columnWidth, rowHeight, columns > 1);
    });

    const jpeg = atob(canvas.toDataURL('image/jpeg', 1).split(',')[1]);
    const image = Array.from(jpeg, byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('') + '>';
    const page = objects.length + 1;
    pages.push(`${page} 0 R`);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Label ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`,
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${image.length} >>\nstream\n${image}\nendstream`,
      `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
    );
  }

  objects[1] = `<< /Type /Pages /Kids [${pages.join(' ')}] /Count ${pages.length} >>`;

  // The PDF uses ASCII throughout, so string lengths are also byte offsets.
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
