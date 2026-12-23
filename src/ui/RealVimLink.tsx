import { strings } from '../i18n';
import { PageLink, type Go } from './NavBar';

/** The way to the page about real editors. */
export function RealVimLink({ go }: { go: Go }) {
  return (
    <PageLink to={{ name: 'realVim' }} go={go} current={false} testId="real-vim-link" className="real-vim-link">
      <strong>{strings.realVim.link}</strong> <span className="dim small">{strings.realVim.linkText}</span>
    </PageLink>
  );
}
