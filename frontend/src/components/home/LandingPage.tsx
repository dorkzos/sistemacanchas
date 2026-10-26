'use client';

import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  Menu,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CanchasService, type CanchaApi } from '../../services/api';
import styles from './LandingPage.module.css';

const slides = [
  {
    sport: 'Fútbol',
    image: '/canchas/futbol.webp',
    alt: 'Cancha de fútbol con césped sintético al atardecer',
    eyebrow: 'Tu próximo partido empieza aquí',
    title: 'Encuentra la cancha para tu próximo juego.',
    description: 'Explora los espacios disponibles y organiza tu partido en pocos pasos.',
  },
  {
    sport: 'Básquetbol',
    image: '/canchas/basquetbol.webp',
    alt: 'Cancha cubierta de básquetbol con piso de madera',
    eyebrow: 'El juego se disfruta en equipo',
    title: 'Un buen encuentro merece un gran espacio.',
    description: 'Consulta superficies, precios y canchas disponibles antes de reservar.',
  },
  {
    sport: 'Vóleibol',
    image: '/canchas/voleibol.webp',
    alt: 'Cancha de vóleibol preparada para un partido',
    eyebrow: 'Arma tu equipo y ven a jugar',
    title: 'Hay un lugar listo para cada partido.',
    description: 'Revisa las opciones disponibles y continúa con tu cuenta de usuario.',
  },
];

function imagenDeCancha(tipo: unknown) {
  if (typeof tipo !== 'string' || !tipo.trim()) return '/canchas/futbol.webp';
  const tipoNormalizado = tipo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (tipoNormalizado.includes('basquet')) return '/canchas/basquetbol.webp';
  if (tipoNormalizado.includes('volei') || tipoNormalizado.includes('voleibol')) {
    return '/canchas/voleibol.webp';
  }
  return '/canchas/futbol.webp';
}

function precioPorHora(precio: unknown) {
  const valor = Number(precio);
  const seguro = Number.isFinite(valor) ? valor : 0;
  return `Bs ${seguro.toLocaleString('es-BO', { maximumFractionDigits: 2 })}`;
}

export default function LandingPage() {
  const [slideActual, setSlideActual] = useState(0);
  const [rotacionActiva, setRotacionActiva] = useState(true);
  const [punteroSobreCarrusel, setPunteroSobreCarrusel] = useState(false);
  const [movimientoReducido, setMovimientoReducido] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [tieneSesion, setTieneSesion] = useState(false);
  const [canchas, setCanchas] = useState<CanchaApi[]>([]);
  const [estadoCanchas, setEstadoCanchas] = useState<'cargando' | 'listas' | 'vacias' | 'error'>('cargando');

  useEffect(() => {
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const actualizarPreferencia = () => {
      setMovimientoReducido(preferencia.matches);
      if (preferencia.matches) setRotacionActiva(false);
    };
    actualizarPreferencia();
    preferencia.addEventListener('change', actualizarPreferencia);

    const token = window.localStorage.getItem('access_token') ?? window.localStorage.getItem('token');
    setTieneSesion(Boolean(token));

    let activo = true;
    CanchasService.getPublicas()
      .then((resultado) => {
        if (!activo) return;
        setCanchas(resultado);
        setEstadoCanchas(resultado.length > 0 ? 'listas' : 'vacias');
      })
      .catch(() => {
        if (activo) setEstadoCanchas('error');
      });

    return () => {
      activo = false;
      preferencia.removeEventListener('change', actualizarPreferencia);
    };
  }, []);

  useEffect(() => {
    if (!rotacionActiva || punteroSobreCarrusel || movimientoReducido) return;
    const temporizador = window.setInterval(() => {
      setSlideActual((actual) => (actual + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(temporizador);
  }, [rotacionActiva, punteroSobreCarrusel, movimientoReducido]);

  function cambiarSlide(direccion: -1 | 1) {
    setSlideActual((actual) => (actual + direccion + slides.length) % slides.length);
  }

  function cerrarMenu() {
    setMenuAbierto(false);
  }

  const slide = slides[slideActual];
  const enlaceCuenta = tieneSesion ? '/portal' : '/login';

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#contenido">Saltar al contenido</a>

      <header className={styles.header}>
        <div className={styles.navInner}>
          <Link className={styles.brand} href="/" aria-label="CourtFlow, inicio" onClick={cerrarMenu}>
            <span className={styles.brandMark} aria-hidden="true">CF</span>
            <span className={styles.brandText}>CourtFlow<span>Canchas deportivas</span></span>
          </Link>

          <button
            className={styles.menuToggle}
            type="button"
            aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuAbierto}
            aria-controls="navegacion-principal"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
          >
            {menuAbierto ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>

          <nav id="navegacion-principal" className={`${styles.navLinks} ${menuAbierto ? styles.navLinksOpen : ''}`} aria-label="Navegación principal">
            <a href="#canchas" onClick={cerrarMenu}>Canchas</a>
            <a href="#como-funciona" onClick={cerrarMenu}>Cómo funciona</a>
            <Link href={enlaceCuenta} className={styles.navLogin} onClick={cerrarMenu}>
              {tieneSesion ? 'Mi portal' : 'Iniciar sesión'}
            </Link>
            {!tieneSesion && (
              <Link href="/registro" className={styles.navRegister} onClick={cerrarMenu}>
                Crear cuenta <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main id="contenido">
        <section
          className={styles.hero}
          aria-label="Presentación de las canchas"
          aria-roledescription="carrusel"
          onMouseEnter={() => setPunteroSobreCarrusel(true)}
          onMouseLeave={() => setPunteroSobreCarrusel(false)}
          onFocusCapture={() => setRotacionActiva(false)}
        >
          <Image
            key={slide.image}
            className={`${styles.heroImage} ${slide.sport === 'Fútbol' ? styles.heroImageFootball : slide.sport === 'Básquetbol' ? styles.heroImageBasketball : ''}`}
            src={slide.image}
            alt={slide.alt}
            fill
            priority={slideActual === 0}
            sizes="(max-width: 760px) 100vw, 1180px"
          />
          <div className={styles.heroShade} aria-hidden="true" />

          <div className={styles.heroContent}>
            <span className={styles.heroEyebrow}><span />{slide.eyebrow}</span>
            <p className={styles.heroSport}>{slide.sport}</p>
            <h1>{slide.title}</h1>
            <p className={styles.heroDescription}>{slide.description}</p>
            <div className={styles.heroActions}>
              <a className={styles.primaryAction} href="#canchas">
                Explorar canchas <ArrowRight size={18} aria-hidden="true" />
              </a>
              {!tieneSesion && <Link className={styles.secondaryAction} href="/registro">Crear cuenta</Link>}
            </div>
          </div>

          <div className={styles.carouselControls}>
            <span className={styles.slideCounter} aria-hidden="true">0{slideActual + 1}<span> / 0{slides.length}</span></span>
            <button className={styles.carouselButton} type="button" aria-label="Imagen anterior" onClick={() => cambiarSlide(-1)}>
              <ArrowLeft size={19} aria-hidden="true" />
            </button>
            <button className={styles.carouselButton} type="button" aria-label="Imagen siguiente" onClick={() => cambiarSlide(1)}>
              <ArrowRight size={19} aria-hidden="true" />
            </button>
            <button
              className={styles.carouselButton}
              type="button"
              aria-label={rotacionActiva ? 'Pausar carrusel' : 'Reanudar carrusel'}
              aria-pressed={!rotacionActiva}
              onClick={() => setRotacionActiva((activa) => !activa)}
            >
              {rotacionActiva ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
            </button>
          </div>
          <div className={styles.carouselDots} role="group" aria-label="Elegir imagen de portada">
            {slides.map((item, index) => (
              <button
                key={item.sport}
                className={`${styles.carouselDot} ${index === slideActual ? styles.carouselDotActive : ''}`}
                type="button"
                aria-label={`Mostrar imagen de ${item.sport}`}
                aria-current={index === slideActual ? 'true' : undefined}
                onClick={() => setSlideActual(index)}
              />
            ))}
          </div>
        </section>

        <section className={styles.benefits} aria-label="Ventajas del sistema">
          <div className={styles.benefitItem}>
            <span className={styles.benefitIcon}><CalendarDays size={20} aria-hidden="true" /></span>
            <span><strong>Consulta disponibilidad</strong><small>Revisa las canchas habilitadas</small></span>
          </div>
          <span className={styles.benefitDivider} aria-hidden="true" />
          <div className={styles.benefitItem}>
            <span className={styles.benefitIcon}><Clock3 size={20} aria-hidden="true" /></span>
            <span><strong>Elige tu horario</strong><small>Continúa con tu cuenta de usuario</small></span>
          </div>
          <span className={styles.benefitDivider} aria-hidden="true" />
          <div className={styles.benefitItem}>
            <span className={styles.benefitIcon}><Check size={20} aria-hidden="true" /></span>
            <span><strong>Organiza el partido</strong><small>Consulta precios antes de reservar</small></span>
          </div>
        </section>

        <section id="canchas" className={styles.courtsSection}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionKicker}>Espacios deportivos</p>
              <h2>Conoce nuestras canchas</h2>
              <p className={styles.sectionIntro}>Información cargada desde el módulo de gestión de canchas.</p>
            </div>
            <Link className={styles.textLink} href={enlaceCuenta}>
              {tieneSesion ? 'Ir a mi portal' : 'Iniciar sesión'} <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>

          {estadoCanchas === 'cargando' && (
            <div className={styles.loadingGrid} aria-label="Cargando canchas">
              {slides.map((item) => <div className={styles.loadingCard} key={item.sport} />)}
            </div>
          )}
          {estadoCanchas === 'error' && (
            <p className={styles.emptyState} role="alert">No se pudieron cargar las canchas ahora. Inténtalo nuevamente cuando el sistema esté disponible.</p>
          )}
          {estadoCanchas === 'vacias' && (
            <p className={styles.emptyState} role="status">Por el momento no hay canchas disponibles para mostrar.</p>
          )}
          {estadoCanchas === 'listas' && (
            <div className={styles.courtGrid}>
              {canchas.map((cancha) => (
                <article className={styles.courtCard} key={cancha.cod_cancha}>
                  <div className={styles.courtImageWrap}>
                    <Image
                      className={styles.courtImage}
                      src={cancha.imagen_url || imagenDeCancha(cancha.tipo)}
                      alt={`Vista de una cancha de ${cancha.tipo || 'deporte'}`}
                      fill
                      sizes="(max-width: 680px) 100vw, (max-width: 1000px) 50vw, 360px"
                    />
                    <span className={styles.courtType}>{cancha.tipo || '—'}</span>
                  </div>
                  <div className={styles.courtInfo}>
                    <div className={styles.courtTitleRow}>
                      <div>
                        <h3>{cancha.nombre || 'Cancha sin nombre'}</h3>
                        <p>{cancha.superficie ? `Superficie: ${cancha.superficie}` : 'Espacio deportivo disponible'}</p>
                      </div>
                      <span className={styles.available}><span />Disponible</span>
                    </div>
                    <div className={styles.courtFooter}>
                      <p><strong>{precioPorHora(cancha.precio_hora)}</strong><span> / hora</span></p>
                      <Link href={enlaceCuenta} aria-label={`${tieneSesion ? 'Continuar para reservar' : 'Iniciar sesión para reservar'} ${cancha.nombre || 'cancha'}`}>
                        Reservar <ArrowUpRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="como-funciona" className={styles.howSection}>
          <div className={styles.howCopy}>
            <p className={styles.sectionKicker}>Fácil de usar</p>
            <h2>Tu siguiente partido está a pocos pasos.</h2>
            <p>Consulta las opciones disponibles y continúa desde la misma cuenta del sistema para gestionar tu reserva.</p>
            <Link className={styles.howAction} href={enlaceCuenta}>
              {tieneSesion ? 'Abrir mi portal' : 'Entrar o crear una cuenta'} <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <ol className={styles.steps}>
            <li><span>01</span><div><strong>Explora</strong><p>Compara tipo de cancha, superficie y precio.</p></div></li>
            <li><span>02</span><div><strong>Accede con tu cuenta</strong><p>Usa el mismo usuario del sistema de gestión.</p></div></li>
            <li><span>03</span><div><strong>Continúa con tu reserva</strong><p>Selecciona la cancha y consulta sus horarios.</p></div></li>
          </ol>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <Link className={styles.brand} href="/" aria-label="CourtFlow, inicio">
            <span className={styles.brandMark} aria-hidden="true">CF</span>
            <span className={styles.brandText}>CourtFlow<span>Canchas deportivas</span></span>
          </Link>
          <p>Encuentra un espacio, reúne a tu equipo y juega.</p>
          <span className={styles.footerCopy}>Sistema de Gestión de Canchas Deportivas</span>
        </div>
      </footer>
    </div>
  );
}
