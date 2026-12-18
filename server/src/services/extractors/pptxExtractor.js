import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { splitTextIntoChunks } from './txtExtractor.js';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  preserveOrder: true,
  trimValues: false,
});

function collectXmlText(nodes, out = []) {
  if (!Array.isArray(nodes)) return out;
  for (const node of nodes) {
    if (node && typeof node === 'object') {
      if ('a:t' in node) {
        const textChildren = node['a:t'];
        if (Array.isArray(textChildren)) {
          for (const child of textChildren) {
            if (child && typeof child['#text'] === 'string') {
              out.push(child['#text']);
            } else if (typeof child === 'string') {
              out.push(child);
            }
          }
        }
      }
      if ('a:p' in node) {
        const before = out.length;
        collectXmlText(node['a:p'], out);
        if (out.length > before) {
          out.push('\n');
        }
        continue;
      }
      for (const key of Object.keys(node)) {
        if (key === ':@' || key === '#text') continue;
        collectXmlText(node[key], out);
      }
    }
  }
  return out;
}

export async function extractPptx(buffer) {
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Could not open PPTX archive. The presentation file may be corrupted or invalid.');
  }

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return numA - numB;
    });

  if (slideFiles.length === 0) {
    throw new Error('No slides were found inside this PPTX file.');
  }

  const sections = [];

  for (const slidePath of slideFiles) {
    const slideNum = Number(slidePath.match(/slide(\d+)\.xml/i)?.[1] || 0);
    const xmlStr = await zip.files[slidePath].async('string');
    const parsed = xmlParser.parse(xmlStr);
    const textParts = collectXmlText(parsed, []);
    let slideText = textParts
      .join(' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // Also include speaker notes if matching notesSlide exists
    const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async('string');
      const parsedNotes = xmlParser.parse(notesXml);
      const notesText = collectXmlText(parsedNotes, [])
        .join(' ')
        .replace(/ *\n */g, '\n')
        .replace(/\b\d+\b\s*$/g, '')
        .trim();
      if (notesText) {
        slideText = slideText ? `${slideText}\n\nSpeaker Notes:\n${notesText}` : `Speaker Notes:\n${notesText}`;
      }
    }

    if (slideText) {
      sections.push(...splitTextIntoChunks(slideText, `Slide ${slideNum}`));
    }
  }

  if (sections.length === 0) {
    throw new Error('The PPTX slides contain no extractable text (slides may contain only images).');
  }

  return {
    pageOrSectionCount: slideFiles.length,
    sections,
  };
}
