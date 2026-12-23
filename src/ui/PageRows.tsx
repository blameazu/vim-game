import type { ReactNode } from 'react';
import { strings } from '../i18n';
import { Emblem } from './Emblem';
import { PageLink, type Go } from './NavBar';
import type { Screen } from './routes';

/** A row that leads to another page: its name, and what is there. */
function PageRow({ to, go, testId, name, text, children }: { to: Screen; go: Go; testId: string; name: string; text: string; children?: ReactNode }) {
  return (
    <PageLink to={to} go={go} current={false} testId={testId} className="page-row">
      <strong>{name}</strong> <span className="dim small">{text}</span>
      {children}
    </PageLink>
  );
}

/** The way to the page about real editors. */
export const RealVimLink = ({ go }: { go: Go }) => <PageRow to={{ name: 'realVim' }} go={go} testId="real-vim-link" name={strings.realVim.link} text={strings.realVim.linkText} />;

/** The way to the list of every chapter, where a player can also skip ahead. It stands for the chapters that are not on the home screen yet. */
export const ChaptersLink = ({ go, later }: { go: Go; later: readonly number[] }) => (
  <PageRow to={{ name: 'chapters' }} go={go} testId="chapters-link" name={later.length > 0 ? strings.select.laterChapters(later.length) : strings.chaptersPage.link} text={strings.chaptersPage.linkText}>
    {later.length > 0 && (
      // A taste of what is ahead.
      <span className="later-emblems" aria-hidden="true">
        {later.slice(0, 5).map((ch) => (
          <Emblem key={ch} chapter={ch} />
        ))}
      </span>
    )}
  </PageRow>
);
