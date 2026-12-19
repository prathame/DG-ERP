import { useState } from 'react';
import { ArrowRight, Search, type LucideIcon } from 'lucide-react';
import type { MasterType } from '../../../../src/features/masters/MastersView';
import { asMasterCount } from '../../../../src/lib/masterCount';
import { useTranslation } from '../../../../src/i18n';

type Props = {
  masters: { id: MasterType; name: string; count: number | string; icon: LucideIcon }[];
  onOpen: (id: MasterType) => void;
};

export function WebMastersHub({ masters, onOpen }: Props) {
  const [search, setSearch] = useState('');
  const { t } = useTranslation();
  const visible = masters.filter(item => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return (
    <section className="business-screen web-masters">
      <header className="business-heading">
        <div>
          <p className="business-eyebrow">Business directory</p>
          <h2>{t('masters.title')}</h2>
          <p>Maintain the records your team uses across billing, inventory and accounts.</p>
        </div>
        <label className="business-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Find a record category</span>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a category" />
        </label>
      </header>
      <div className="business-sheet master-directory">
        {visible.map(({ id, name, count, icon: Icon }) => (
          <button key={id} type="button" onClick={() => onOpen(id)} className="master-directory-row">
            <span className="master-directory-icon">
              <Icon size={22} />
            </span>
            <span className="master-directory-name">{name}</span>
            {count !== '' && (
              <span className="master-directory-count">{asMasterCount(count).toLocaleString('en-IN')} records</span>
            )}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        ))}
        {!visible.length && (
          <div className="business-empty" role="status">
            <h3>No matching categories</h3>
            <p>Try a shorter search.</p>
          </div>
        )}
      </div>
    </section>
  );
}
