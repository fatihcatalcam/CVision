import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ArticlePage } from '../guide/ArticlePage';
import { TemplateThumb } from './TemplateThumb';
import { useAuth } from '../../context/AuthContext';
import {
  CV_BUILDER_PATH, CV_TEMPLATES_PATH, CV_TEMPLATE_PAGES, TEMPLATE_PAGE_COPY as C,
  templatePagePath, templatePageSections, templatePageTitle,
} from '../../content/cvTemplates';

/** /cv-sablonlari/<slug> - one template: a large preview, who it suits, and a way to build with it. */
export function CvTemplatePage() {
  const { slug } = useParams<{ slug: string }>();
  const { isAuthenticated } = useAuth();
  const page = CV_TEMPLATE_PAGES.find((p) => p.slug === slug);
  if (!page) return <Navigate to={CV_TEMPLATES_PATH} replace />;

  const build = `${CV_BUILDER_PATH}?sablon=${page.id}`;
  const title = templatePageTitle(page);

  return (
    <ArticlePage
      key={page.id}
      path={templatePagePath(page.id)}
      copy={{
        metaTitle: page.metaTitle,
        metaDescription: page.metaDescription,
        back: C.back,
        title,
        ctaTitle: C.ctaTitle(page),
        ctaButton: C.ctaButton,
        ctaNote: C.ctaNote,
      }}
      contentLang="tr"
      ctaPath={build}
      backPath={CV_TEMPLATES_PATH}
      slug={`cv-template-${page.id}`}
      content={{ tr: templatePageSections(page) }}
      intro={page.intro}
    >
      <div className="flex flex-col sm:flex-row gap-6 items-start">
        <TemplateThumb template={page.id} maxWidth={397} />
        <div className="space-y-3">
          <Link
            to={build}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[var(--radius-md)] bg-[#16a34a] text-white hover:bg-[#15803d] transition-colors"
          >
            {C.ctaButton} <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="text-xs text-[#6B6A65]">{C.sampleNote}</p>
          <p className="text-sm text-[#444] dark:text-[#c8c6c3] max-w-xs">
            {C.fixLead}{' '}
            <Link to={isAuthenticated ? '/dashboard' : '/try'} className="underline font-semibold">{C.fixLink}</Link>
          </p>
        </div>
      </div>
      <section>
        <h2 className="text-xl font-bold text-[#111111] dark:text-[#e8e7e4] tracking-tight mb-3">{C.others}</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {CV_TEMPLATE_PAGES.filter((p) => p.id !== page.id).map((p) => (
            <li key={p.id}><Link to={templatePagePath(p.id)} className="underline text-[#1B3A6B] dark:text-[#4a7dd1]">{p.name}</Link></li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-[#444] dark:text-[#c8c6c3]">
          {C.guideLead}{' '}
          <Link to="/ats-uyumlu-cv-nasil-hazirlanir" className="underline">{C.guideLink}</Link> {C.guideTail}
        </p>
      </section>
    </ArticlePage>
  );
}
