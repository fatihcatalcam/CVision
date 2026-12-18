import { Link } from 'react-router-dom';
import { ArticlePage } from '../guide/ArticlePage';
import { TemplateThumb } from './TemplateThumb';
import {
  CV_BUILDER_PATH, CV_TEMPLATES_PAGE, CV_TEMPLATES_PATH, CV_TEMPLATES_SECTIONS, CV_TEMPLATE_PAGES, templatePagePath,
} from '../../content/cvTemplates';

/**
 * /cv-sablonlari - the nine templates, Turkish only (see content/cvTemplates).
 * Each card is drawn live from the same component as the builder's preview,
 * with the invented sample CV, and links to that template's own page.
 */
export function CvTemplatesPage() {
  return (
    <ArticlePage
      path={CV_TEMPLATES_PATH}
      copy={CV_TEMPLATES_PAGE}
      contentLang="tr"
      ctaPath={CV_BUILDER_PATH}
      slug="cv-templates"
      content={{ tr: CV_TEMPLATES_SECTIONS }}
      intro={CV_TEMPLATES_PAGE.definition}
    >
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-5">
        {CV_TEMPLATE_PAGES.map((page) => (
          <li key={page.id}>
            <Link to={templatePagePath(page.id)} className="group block">
              <TemplateThumb template={page.id} maxWidth={198} />
              <span className="mt-2 block text-sm font-semibold text-[#111111] dark:text-[#e8e7e4] group-hover:underline">
                {page.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </ArticlePage>
  );
}
