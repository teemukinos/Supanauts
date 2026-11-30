import {cities} from '../lib/builderday';
import styles from './builderday-showcase.module.css';

const participatingCities = [...cities].sort((a, b) => a.city.localeCompare(b.city, 'en'));

export function BuilderDayShowcase() {
  return (
    <section className={`bd-home ${styles.showcase}`} aria-labelledby="builderday-title">
      <div className={styles.intro}>
        <p className="bd-label">DECEMBER 10 / {cities.length} CITIES / 90 MINUTES</p>
        <h2 id="builderday-title">THE WORLD IS<br/><em>BUILDING.</em></h2>
        <p>One global build. Find your city and join in.</p>
        <a className="bd-button" href="/builderday">
          Explore Builder Day <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className={styles.directory}>
        <p className="bd-label" id="builderday-cities">FIND YOUR LOCAL BUILDER DAY</p>
        <ul className={styles.cities} aria-labelledby="builderday-cities">
          {participatingCities.map(({city, url}) => (
            <li key={city}>
              <a href={url} target="_blank" rel="noreferrer" aria-label={`${city} Builder Day on Luma (opens in a new tab)`}>
                <span>{city}</span><span className={styles.arrow} aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
