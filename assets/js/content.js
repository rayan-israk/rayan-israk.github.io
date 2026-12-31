// Edit this object to update links, projects and photographs.
// Leave missing values empty. File paths are relative to the repository root.
const portfolio = {
  email: "muhammad.rayan.israk@gmail.com",
  phone: "+48 697 866 480",
  socials: {
    GitHub: "https://github.com/rayan-israk"
  },
  projects: [
    {
      category: "Web development",
      title: "Personal portfolio website",
      image: "assets/images/site-preview.webp",
      framed: true,
      summary: "A nine-page portfolio that brings my engineering studies, leadership at NIV and interest in photography together.",
      tags: ["HTML5", "CSS3", "JavaScript", "Git"],
      contribution: "I set the visual direction, from the navy palette to the engineering theme. I organised the content into separate pages so visitors can share a project or go straight to my résumé.",
      results: "Visitors can switch themes, browse the gallery with a keyboard and download my résumé. The site passed layout checks at 25 screen widths and supports reduced motion.",
      links: { "Visit the home page": "index.html" }
    }
  ],
  photos: [
    // { src: "assets/images/your-photo.webp", alt: "", caption: "" }
  ],
  showExamples: true
};

// Credited sample images appear only while the photo list is empty.
const sampleGallery = [
  {
    src: "assets/images/sample-1.webp",
    alt: "A glacier winding between snowy peaks at dusk in the Swiss Alps",
    caption: "Swiss Alps",
    credit: "Sam Ferrara",
    source: "https://unsplash.com/photos/uOi3lg8fGl4"
  },
  {
    src: "assets/images/sample-2.webp",
    alt: "Long-tail boats off Ko Phi Phi in Thailand under a pink sky",
    caption: "Ko Phi Phi",
    credit: "Jonny Clow",
    source: "https://unsplash.com/photos/bl5T3frR9pc"
  },
  {
    src: "assets/images/sample-3.webp",
    alt: "The Milky Way above a snowy mountain ridge in Moena, Italy",
    caption: "Moena",
    credit: "Benjamin Voros",
    source: "https://unsplash.com/photos/phIFdC6lA4E"
  }
];
