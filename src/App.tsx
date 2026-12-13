import styles from './App.module.scss';
import plan from './living-room.svg';

export default function App() {
  return (
    <main className={styles.page}>
      <div>
        <p className={styles.status}>Редактор у розробці</p>
        <h1 className={styles.title}>
          Interior
          <br />
          Generator
        </h1>
        <p className={styles.description}>
          Тут можна буде накреслити план квартири, позначити вікна й двері та
          порівняти варіанти розташування меблів.
        </p>
      </div>
      <figure className={styles.preview}>
        <img
          src={plan}
          alt="План вітальні з диваном біля стіни та столом біля вікна"
        />
        <figcaption>
          Ескіз вітальні <span>20 м²</span>
        </figcaption>
      </figure>
    </main>
  );
}
