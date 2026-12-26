// pdfmake and its fonts are large, so they're only downloaded when needed
let pdfMakePromise = null;

export const loadPdfMake = () => {
  if (!pdfMakePromise) {
    pdfMakePromise = Promise.all([
      import("pdfmake/build/pdfmake"),
      import("pdfmake/build/vfs_fonts"),
    ])
      .then(([pdfMakeModule, fontsModule]) => {
        const pdfMake = pdfMakeModule.default || pdfMakeModule;
        const pdfFonts = fontsModule.default || fontsModule;
        pdfMake.vfs = pdfFonts.pdfMake.vfs;
        return pdfMake;
      })
      .catch((error) => {
        pdfMakePromise = null; // let the next tap try again
        throw error;
      });
  }
  return pdfMakePromise;
};
