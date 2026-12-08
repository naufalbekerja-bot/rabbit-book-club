function normalizeIsbn(raw) {
  const cleaned = String(raw || '')
    .replace(/[^0-9xX]/g, '')
    .toUpperCase();
  if (/^(\d{9}[\dX]|\d{13})$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

async function fetchJsonWithTimeout(url, fetchImpl, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCoverDataUrl(url, fetchImpl, timeoutMs = 4500) {
  if (!url || typeof url !== 'string') return '';
  const safeUrl = url.replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(safeUrl)) return '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(safeUrl, { signal: controller.signal });
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 450000) return '';
    const mime = ct.split(';')[0].trim();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) return '';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Look up book metadata by ISBN-10 or ISBN-13 using Open Library and Google Books.
 */
async function lookupIsbn(rawIsbn, fetchImpl = fetch) {
  const isbn = normalizeIsbn(rawIsbn);
  if (!isbn) {
    return { error: 'Invalid ISBN. Please enter 10 or 13 digits.', status: 400 };
  }

  let title = '';
  let author = '';
  let totalPages = null;
  let genre = '';
  let coverUrl = '';

  // 1. Try Open Library
  const olData = await fetchJsonWithTimeout(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`,
    fetchImpl
  );
  const olEntry = olData && olData[`ISBN:${isbn}`];
  if (olEntry) {
    title = olEntry.title || '';
    if (Array.isArray(olEntry.authors) && olEntry.authors.length) {
      author = olEntry.authors.map((a) => a.name).filter(Boolean).join(', ');
    }
    if (Number.isInteger(olEntry.number_of_pages) && olEntry.number_of_pages > 0) {
      totalPages = olEntry.number_of_pages;
    }
    if (Array.isArray(olEntry.subjects) && olEntry.subjects.length) {
      genre = olEntry.subjects[0].name || '';
    }
    if (olEntry.cover) {
      coverUrl = olEntry.cover.medium || olEntry.cover.large || olEntry.cover.small || '';
    }
  }

  // 2. Supplement or fallback with Google Books (strong coverage for Indonesian titles)
  if (!title || !author || !totalPages || !coverUrl) {
    const gbData = await fetchJsonWithTimeout(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}`,
      fetchImpl
    );
    const vol = gbData && Array.isArray(gbData.items) && gbData.items[0] && gbData.items[0].volumeInfo;
    if (vol) {
      if (!title && vol.title) title = vol.title;
      if (!author && Array.isArray(vol.authors) && vol.authors.length) {
        author = vol.authors.join(', ');
      }
      if (!totalPages && Number.isInteger(vol.pageCount) && vol.pageCount > 0) {
        totalPages = vol.pageCount;
      }
      if (!genre && Array.isArray(vol.categories) && vol.categories.length) {
        genre = vol.categories[0];
      }
      if (!coverUrl && vol.imageLinks) {
        coverUrl = vol.imageLinks.thumbnail || vol.imageLinks.smallThumbnail || '';
      }
    }
  }

  if (!title) {
    return { error: 'Book not found for this ISBN. You can still enter the details manually.', status: 404 };
  }

  const coverImage = await fetchCoverDataUrl(coverUrl, fetchImpl);

  return {
    book: {
      isbn,
      title: String(title).slice(0, 140),
      author: String(author || '').slice(0, 100),
      total_pages: totalPages || null,
      genre: String(genre || 'General').slice(0, 50),
      cover_image: coverImage,
    },
  };
}

module.exports = {
  normalizeIsbn,
  lookupIsbn,
};
