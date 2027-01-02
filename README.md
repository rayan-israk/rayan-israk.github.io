# rayan-israk.github.io

My personal portfolio website

[Desktop screenshot](screenshots/desktop.png) · [Tablet screenshot](screenshots/tablet.png) · [Mobile screenshot](screenshots/mobile.png) · [Light theme](screenshots/light.png) · [Eight interior pages](screenshots/pages.jpg)

I’m Md Rayan Israk, a mechanical engineering student at AGH University of Krakow. This nine-page portfolio uses HTML, CSS and vanilla JavaScript. GitHub Pages can serve it from the root of a repository or a project subpath. There is no build step, backend, package installation, analytics service or API key. The fonts, illustrations, photographs and résumé are served from this repository.

## Preview locally

Run this command from the folder that contains `index.html`. It uses Python 3 for a local file server only.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [the local site](http://127.0.0.1:3000/) in a browser. Stop the server with Ctrl+C. You can also use any other static file server.

## Update the portfolio

| What to change | Where to edit |
| --- | --- |
| Name, introduction and biography | [index.html](index.html) and [about.html](about.html) |
| Robotic arm | Change the three block links, icons and labels in [index.html](index.html). The model and motion are in [arm.js](assets/js/arm.js) and its layout is in [arm.css](assets/css/arm.css). |
| Education | Edit the degree and its status in [education.html](education.html). The timeline works without study dates. |
| Technical and professional skills | Edit the three articles in [skills.html](skills.html). Keep the language and skill fields in the Person JSON-LD in `index.html` in sync. |
| Leadership | Edit the NIV founding date, mission, responsibilities and organisation link in [experience.html](experience.html). |
| Email, phone, social profiles, project cards and photographs | The `portfolio` object at the top of [assets/js/content.js](assets/js/content.js) supplies [contact.html](contact.html), [projects.html](projects.html), [photography.html](photography.html) and the social links on every page. |
| Résumé | Replace [md-rayan-israk-resume.pdf](assets/documents/md-rayan-israk-resume.pdf) with your own PDF using the same filename. Refresh the preview image in [resume.html](resume.html) as described below. |
| Search and sharing text | Edit the title, description, author and Open Graph tags on each page. The Person JSON-LD lives in `index.html`. Add a canonical URL for each page when you know your public domain. |
| Colours, typography and layout | [assets/css/style.css](assets/css/style.css). The two palettes are at the top. |
| Logo | [assets/images/mark.svg](assets/images/mark.svg) supplies the Ri monogram in the header, footer and browser tab. When replacing it, update the version in the `?v=ri` suffix on all nine pages to refresh cached icons. |
| Theme selection | [assets/js/theme.js](assets/js/theme.js) sets `data-rayan-mode` on the root element before the first paint. Keep the script immediately after the stylesheet in the head, without `defer` or `async`. When changing the theme, update the script and stylesheet versions on all nine pages to refresh browser caches. |
| Kraków time and interactive controls | [assets/js/site.js](assets/js/site.js). The clock uses `Europe/Warsaw` and automatically follows daylight saving time. |

### Homepage robotic arm

Move the pointer or drag on the arm to guide its gripper. Choose Projects, Skills or Photos to lift a block and open the corresponding page. You can also tab to a block, switch blocks with the arrow keys and press Enter. Escape cancels a pickup. The pause button stops tracking and leaves the links usable. With reduced motion enabled, tracking starts paused.

The arm uses a 2D canvas to draw the model in JavaScript. Only the homepage loads it. Each block is an ordinary relative link with the class `cargo`. Keep the `--slot` value when changing the label, SVG icon or destination so the block stays over its pad. If you move a slot, update its matching pad in the workbench SVG. After changing the design, refresh [the project thumbnail](assets/images/site-preview.webp) and the homepage screenshots.

### Résumé and personal details

The résumé is a separate document. When you change it, save the PDF under its existing filename and export its first page as [assets/images/resume.webp](assets/images/resume.webp) for the visual preview. The home page download and the résumé page both use the same PDF. If your location changes, update the text, clock time zone, clock face label and decorative map.

### Navigation and transitions

Every page has its own HTML file, heading and metadata. The header and footer links are regular relative URLs that work without a client-side router. When renaming or adding a page, update the header links across the nine HTML files, the footer links to the next page, the page numbers and the `aria-current="page"` attributes. The last page links back home.

The site uses native cross-document View Transitions on supported browsers. Other browsers can use the short click fade in `initPageMotion()` in [site.js](assets/js/site.js). The shared entrance effects and timing are in the motion section at the end of [style.css](assets/css/style.css). The sky layer shifts slightly with a mouse or trackpad. Enabling reduced motion turns off the transitions, depth shift and decorative animation.

The theme button remembers your selection in local storage under `rayan-appearance`, with session storage and tab history as backups. Each press advances a revision number. On refresh or navigation, the latest selection wins over older history entries, old links and legacy `rayan-theme` preferences. A choice in another tab takes effect on your next page load. If neither storage nor navigation state can carry the choice, internal links pass a temporary theme parameter that the destination removes. No cookies or backend are needed.

The star field is [assets/images/sky.webp](assets/images/sky.webp). Adjust `.sky` in the stylesheet to change its opacity or crop. The grid is a separate layer on `main::after` so it stays aligned as the sky moves.

### Contact details

In `content.js`, set `email` and `phone` to details you want visitors to see. Include the country code in the phone number. The page builds clickable email and telephone links. Each entry under `socials` pairs a visible label with the full URL of a personal profile and appears on the contact page and in every footer. The NIV Facebook link stays on the Experience page.

Leave unavailable values as `""` to hide them. If you remove a contact method, also update the résumé PDF, preview image and any screenshots containing it. Any file you upload to GitHub Pages can become public. Never put passwords or private credentials in these files.

### Featured projects

The portfolio website is the first entry in the `projects` array. To add another project, copy the following structure after it, separated by a comma. Replace the bracketed fields with confirmed details.

```js
{
  title: "[Project name]",
  category: "[Area of work]",
  image: "assets/images/[cover-filename].webp",
  summary: "[What the project does]",
  contribution: "[Your role and approach]",
  results: "[What you made, learned or verified]",
  tags: ["[Tool or method]"],
  links: { "View source": "", "Visit site": "" }
}
```

Each card opens an accessible dialog. Only the title and summary are required. The contribution, results, tools and links appear when provided. Omit `image` for a text-only card. Use `framed: true` to show an uncropped screenshot. Use full HTTPS addresses for external links or `index.html` to return to the home page. The GitHub profile is a personal link. Add a source URL only when the project repository is available.

### Photography

Save photographs in `assets/images/`. A WebP or JPEG around 1440 pixels wide works well. Each object in the `photos` array needs a relative file path and descriptive alt text. A caption is optional.

```js
{
  src: "assets/images/[photo-filename].webp",
  alt: "[Describe the scene for someone who cannot see the photo]",
  caption: "[Place or title]"
}
```

Your first valid entry replaces the entire sample gallery. The viewer supports swiping, arrow keys and Escape. If a photographer needs attribution, the optional `credit` and `source` fields accept a name and a full source URL.

Set `showExamples` to `false` to hide the sample photographs while your own list is empty. The page will then show a short notice. This setting does not affect the featured project or homepage arm.

## Publish on GitHub Pages

1. Put these files in the repository you want to publish. Keep all nine HTML files, `.nojekyll` and the `assets` folder at the repository root.
2. Commit and push the files to your chosen branch.
3. In the GitHub repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose the branch, usually `main`, and the `/ (root)` folder. Save the settings.
5. Once GitHub finishes deploying, follow the URL shown under Pages. Confirm that the robotic arm, fonts and PDF load there.

Use relative paths like `assets/images/photo.webp` in HTML and in the content file. Avoid a leading slash so project subpaths work. Paths inside CSS are relative to the stylesheet itself. Filenames on GitHub Pages are case-sensitive.

## Checks after an update

The optional [theme regression test](tests/test_theme.py) runs on a temporary local server in desktop and mobile Chromium. Run `python3 tests/test_theme.py` with Python Playwright and Chromium installed. To set up a test environment, run `python3 -m pip install playwright` and `python3 -m playwright install chromium` in a virtual environment. The website itself needs neither tool. Run `python3 tests/test_arm.py` to check pointer tracking, pickups, block destinations, keyboard navigation, touch and reduced motion.

- Check the layout on both a small phone and a wide screen. Test the menu, direct links to each page, browser back and forward navigation, and the résumé download.
- Start in light mode on Projects, visit Home and About, then select dark mode. Refresh About, return to Home and open Education. Refresh again. Check that the page stays dark during the transition and after loading. Repeat in light mode, then try Back and Forward. Check the theme button and browser toolbar too. Repeat on a phone and with browser storage blocked.
- Tab through the controls. Open the project and photo dialogs with Enter, use the arrow keys to change images, and close with Escape.
- Check that new photographs have alt text and that all external URLs work. Confirm the browser console shows no missing resources.
- Set your operating system to reduce motion to check the static version of the transitions.

## Assets and credits

The sky texture was generated for this portfolio. The AGH building and the gears are stylized SVG drawings. The homepage arm is drawn from geometry in JavaScript. The earlier turbofan, telescope and camera illustrations are no longer loaded. The portfolio project image is a screenshot of this site.

The sample photographs are by the following photographers and are used under the [Unsplash License](https://unsplash.com/license).

- [Sam Ferrara, Swiss Alps](https://unsplash.com/photos/uOi3lg8fGl4)
- [Jonny Clow, Ko Phi Phi](https://unsplash.com/photos/bl5T3frR9pc)
- [Benjamin Voros, Moena](https://unsplash.com/photos/phIFdC6lA4E)

The map uses [Natural Earth](https://www.naturalearthdata.com/) public-domain land boundaries. The locally hosted typefaces are [DM Sans](assets/fonts/DM-Sans-LICENSE.txt) and [IBM Plex Mono](assets/fonts/IBM-Plex-Mono-LICENSE.txt), distributed through Fontsource under the SIL Open Font License.
