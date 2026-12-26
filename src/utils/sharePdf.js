// Hands the PDF to a phone's share menu, or else downloads it

const asFile = (blob, name) =>
  new File([blob], name, { type: "application/pdf" });

const canShareFile = (file) => {
  try {
    return Boolean(navigator.share && navigator.canShare({ files: [file] }));
  } catch {
    return false;
  }
};

export const canSharePdf = () => canShareFile(asFile("", "Bill.pdf"));

// makeDefinition is called for each use, since pdfmake changes what it's given
export const deliverPdf = async ({
  pdfMake,
  makeDefinition,
  filename,
  share,
}) => {
  if (share) {
    try {
      const blob = await new Promise((resolve) =>
        pdfMake.createPdf(makeDefinition()).getBlob(resolve)
      );
      const file = asFile(blob, filename);
      if (canShareFile(file)) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") return; // closed the menu
    }
  }
  pdfMake.createPdf(makeDefinition()).download(filename);
};
