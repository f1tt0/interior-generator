import styles from './Header.module.scss';

export default function Header() {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Interior Generator</h1>
      <p className={styles.tagline}>
        План кімнати з зонами й меблями за вашими розмірами
      </p>
    </header>
  );
}
