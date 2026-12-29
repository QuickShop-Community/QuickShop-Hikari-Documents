import React from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Icon from './Icons';
import styles from './index.module.css';

const quickRefs = [
  {
    icon: 'bolt',
    title: 'Install & Setup',
    description: 'Requirements, dependencies, and your first chest shop.',
    to: '/docs/setup/install',
  },
  {
    icon: 'settings',
    title: 'Config Reference',
    description: 'Search 290+ config.yml keys and defaults.',
    to: '/docs/configuration/config-reference',
  },
  {
    icon: 'code',
    title: 'Commands Reference',
    description: 'Browse all player and admin /qs commands.',
    to: '/docs/configuration/commands-reference',
  },
  {
    icon: 'sliders',
    title: 'Permissions',
    description: 'Inspect permission nodes, groups, and risk levels.',
    to: '/docs/configuration/permissions-reference',
  },
];

const topics = [
  {
    icon: 'rocket',
    kicker: 'Start',
    title: 'Getting Started',
    description: 'Install QuickShop-Hikari on PaperMC, configure permissions, and open your first shop.',
    to: '/docs/setup/install',
  },
  {
    icon: 'cart',
    kicker: 'Core',
    title: 'Shop Management',
    description: 'Displays, stacking shops, taxes, shop states, tags, history, and protection.',
    to: '/docs/modules/shops/shop-basic',
  },
  {
    icon: 'users',
    kicker: 'Walkthroughs',
    title: 'Guides & Examples',
    description: 'Practical server recipes for admin shops, marketplaces, and multi-currency setups.',
    to: '/docs/guides',
  },
  {
    icon: 'puzzle',
    kicker: 'Ecosystem',
    title: 'Addons & Compatibility',
    description: 'Official addons, map integrations, claim protection, and custom item matchers.',
    to: '/docs/category/integrations',
  },
  {
    icon: 'code',
    kicker: 'Extend',
    title: 'Developer API',
    description: 'Maven/Gradle setup, custom events, tax providers, layout APIs, and internals.',
    to: '/docs/development/01-getting-start',
  },
  {
    icon: 'wrench',
    kicker: 'Support',
    title: 'FAQ & Help',
    description: 'Answers to common questions, compatibility notes, and migration comparisons.',
    to: '/docs/faq/frequently-asked-questions',
  },
];

export default function Home() {
  const logo = useBaseUrl('img/quickshop-hikari-logo.png');

  return (
    <Layout
      title="Documentation"
      description="QuickShop Hikari documentation, guides, configuration and developer resources."
    >
      <main className={styles.page}>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}>
              <span className={styles.dot} aria-hidden="true" />
              <span>QuickShop-Hikari 6.3 · PaperMC 1.20 – 26.4.1 · Java 25</span>
            </div>
            <h1>
              QuickShop Hikari
              <br />
              <em>Documentation</em>
            </h1>
            <p className={styles.heroLead}>
              Guides, searchable configuration &amp; command references, and developer APIs for the
              modern chest shop plugin on PaperMC.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primary} to="/docs/setup/install">
                Get Started <Icon name="arrow" size={17} />
              </Link>
              <Link className={styles.secondary} to="/docs/configuration/config-reference">
                Config Reference
              </Link>
              <Link
                className={styles.secondary}
                href="https://modrinth.com/plugin/quickshop-hikari/versions"
              >
                Download <Icon name="download" size={16} />
              </Link>
            </div>
            <div className={styles.heroMeta}>
              <Link href="https://github.com/QuickShop-Community/QuickShop-Hikari">
                <Icon name="github" size={15} /> GitHub
              </Link>
              <span className={styles.metaSep} aria-hidden="true">·</span>
              <Link href="https://discord.gg/Bu3dVtmsD3">
                <Icon name="discord" size={15} /> Discord
              </Link>
              <span className={styles.metaSep} aria-hidden="true">·</span>
              <Link to="/docs/changelogs/6.3.0.6">
                <Icon name="changelog" size={15} /> Changelog v6.3.0.6
              </Link>
            </div>
          </div>

          <div className={styles.heroVisual}>
            <div className={styles.emblemCard}>
              <div className={styles.emblemGlow} aria-hidden="true" />
              <div className={styles.diamond} aria-hidden="true" />
              <img src={logo} alt="QuickShop Hikari logo" />
              <div className={styles.emblemBadges}>
                <span>290+ Config Keys</span>
                <span>100+ Permissions</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.quickStrip} aria-label="Quick references">
          {quickRefs.map((item) => (
            <Link key={item.title} to={item.to} className={styles.quickItem}>
              <span className={styles.iconBox}>
                <Icon name={item.icon} size={20} />
              </span>
              <span className={styles.quickText}>
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
            </Link>
          ))}
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div>
              <span className={styles.sectionKicker}>EXPLORE</span>
              <h2>Browse the Documentation</h2>
            </div>
            <p className={styles.sectionLead}>
              Everything you need to install, configure, troubleshoot, and extend QuickShop Hikari.
            </p>
          </div>
          <div className={styles.topicGrid}>
            {topics.map((item) => (
              <Link key={item.title} to={item.to} className={styles.topicCard}>
                <div className={styles.topicTop}>
                  <span className={styles.iconBox}>
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className={styles.topicKicker}>{item.kicker}</span>
                  <span className={styles.topicArrow}>
                    <Icon name="arrow" size={16} />
                  </span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </Link>
            ))}
          </div>
        </section>

        <section className={styles.communityBar} aria-label="Community and releases">
          <div className={styles.communityCopy}>
            <strong>Need help or looking for releases?</strong>
            <span>Join the community Discord, browse source code, or read the latest changelog.</span>
          </div>
          <div className={styles.communityActions}>
            <Link className={styles.pillLink} href="https://discord.gg/Bu3dVtmsD3">
              <Icon name="discord" size={16} /> Discord
            </Link>
            <Link
              className={styles.pillLink}
              href="https://github.com/QuickShop-Community/QuickShop-Hikari"
            >
              <Icon name="github" size={16} /> GitHub
            </Link>
            <Link
              className={styles.pillLink}
              href="https://modrinth.com/plugin/quickshop-hikari/versions"
            >
              <Icon name="modrinth" size={16} /> Modrinth
            </Link>
            <Link className={styles.pillLink} to="/docs/changelogs/6.3.0.6">
              <Icon name="changelog" size={16} /> v6.3.0.6
            </Link>
          </div>
        </section>
      </main>
    </Layout>
  );
}
