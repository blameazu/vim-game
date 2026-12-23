import { strings } from '../i18n';
import { PageLink, type Go } from './NavBar';
import type { Screen } from './routes';

/** A row that leads to another page: its name, and what is there. */
function PageRow({ to, go, testId, name, text }: { to: Screen; go: Go; testId: string; name: string; text: string }) {
  return (
    <PageLink to={to} go={go} current={false} testId={testId} className="page-row">
      <strong>{name}</strong> <span className="dim small">{text}</span>
    </PageLink>
  );
}

/** The way to the page about real editors. */
export const RealVimLink = ({ go }: { go: Go }) => <PageRow to={{ name: 'realVim' }} go={go} testId="real-vim-link" name={strings.realVim.link} text={strings.realVim.linkText} />;

/** The way to the list of every chapter, where a player can also skip ahead. */
export const ChaptersLink = ({ go }: { go: Go }) => <PageRow to={{ name: 'chapters' }} go={go} testId="chapters-link" name={strings.chaptersPage.link} text={strings.chaptersPage.linkText} />;
