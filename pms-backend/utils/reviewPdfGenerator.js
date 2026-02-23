const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const uploadsRoot = path.join(__dirname, '..', 'uploads', 'reviews');

const ensureUploadsDir = () => {
  if (!fs.existsSync(uploadsRoot)) {
    fs.mkdirSync(uploadsRoot, { recursive: true });
  }
};

const formatAnswerValue = (value) => {
  if (value === null || value === undefined) return 'N/A';
  if (typeof value === 'number') return value.toString();
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, val]) => `${key}: ${val}`)
      .join(', ');
  }
  return value.toString();
};

const writeStageAnswers = (doc, stage) => {
  doc.fontSize(14).fillColor('#111827').text(stage.label, { underline: true });
  doc.moveDown(0.25);

  doc.fontSize(10).fillColor('#4b5563');
  doc.text(`Status: ${stage.status.toUpperCase()}`);
  if (stage.submittedByName) {
    doc.text(`Submitted by: ${stage.submittedByName}`);
  }
  if (stage.submittedAt) {
    doc.text(`Submitted at: ${new Date(stage.submittedAt).toLocaleString()}`);
  }
  doc.moveDown(0.5);

  stage.answers.forEach((answer) => {
    const question = stage.questions?.find((q) => q.questionId === answer.questionId);
    const label = question?.label || answer.questionId;
    doc.fontSize(12).fillColor('#1f2937').text(label);
    doc.fontSize(11).fillColor('#111827').text(formatAnswerValue(answer.value));
    if (answer.comment) {
      doc.fontSize(10).fillColor('#6b7280').text(`Comment: ${answer.comment}`);
    }
    doc.moveDown(0.5);
  });

  if (stage.submissionNote) {
    doc.fontSize(10).fillColor('#374151').text(`Stage note: ${stage.submissionNote}`);
  }
  doc.moveDown(1);
};

const generateReviewPdf = async (reviewDoc) => {
  ensureUploadsDir();

  const fileName = `review-${reviewDoc._id}-${Date.now()}.pdf`;
  const filePath = path.join(uploadsRoot, fileName);
  const pdf = new PDFDocument({ margin: 50, size: 'A4' });
  const writeStream = fs.createWriteStream(filePath);

  pdf.pipe(writeStream);

  pdf.fontSize(20).fillColor('#0f172a').text(reviewDoc.title, { align: 'left' });
  pdf.moveDown(0.5);
  pdf.fontSize(12).fillColor('#475569');
  pdf.text(`Period: ${reviewDoc.periodLabel || 'N/A'}`);
  pdf.text(`Status: ${reviewDoc.status}`);
  if (reviewDoc.completedAt) {
    pdf.text(`Completed at: ${new Date(reviewDoc.completedAt).toLocaleString()}`);
  }
  pdf.moveDown(0.5);

  pdf.fontSize(12).fillColor('#111827').text('Employee Details', { underline: true });
  const snapshot = reviewDoc.employeeSnapshot || {};
  pdf.fontSize(11).fillColor('#1f2937');
  pdf.text(`Name: ${snapshot.fullName || 'N/A'}`);
  pdf.text(`Designation: ${snapshot.designation || 'N/A'}`);
  pdf.text(`Department: ${snapshot.departmentName || 'N/A'}`);
  pdf.moveDown(1);

  reviewDoc.stages.forEach((stage) => {
    if (stage.answers && stage.answers.length) {
      writeStageAnswers(pdf, stage);
    }
  });

  pdf.end();

  await new Promise((resolve, reject) => {
    writeStream.on('finish', resolve);
    writeStream.on('error', reject);
  });

  const relativePath = path.posix.join('reviews', fileName);

  return {
    fileName,
    path: relativePath,
    generatedAt: new Date(),
  };
};

module.exports = generateReviewPdf;
