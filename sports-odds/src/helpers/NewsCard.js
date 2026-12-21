import styles from "@/styles/NBA.module.css";

function NewsCard({ news }) {
  return (
    <div className={styles.newInfo}>
      <a href={news.links} className={styles.new_a}>
        <img
          className={styles.Pic}
          alt={news.headline}
          src={news.image}
          loading="lazy"
        />
      </a>
      <header className={styles.newsTitle}>{news.headline}</header>
      {news.description && (
        <p className={styles.newsDescription}>{news.description}</p>
      )}
    </div>
  );
}

export default NewsCard;
