// Familias de giro: unen las clases SCIAN del DENUE (México) con las categorías de Overture Maps
// (mundial) para que el grupo de comparación sea "del mismo giro" venga de la fuente que venga.
// Un negocio cuyo giro no está aquí se compara con los de su misma categoría en su fuente.
// Este archivo lo usan la app y los scripts de importación (Node lo lee sin compilar).

export type Familia = {
  clave: string;
  singular: string; // "veterinaria"
  plural: string; // "veterinarias"
  scian: string[]; // clases SCIAN exactas
  overture: string[]; // categorías de Overture (taxonomy.primary)
  busquedas: string[]; // cómo lo buscaría un cliente
  servicio: "tratamiento" | "servicio" | "platillo";
  claves: string[]; // palabras que delatan una página de servicio en su sitio
  salud: boolean;
  femenino?: boolean; // "las veterinarias cercanas"
};

export const FAMILIAS: Familia[] = [
  {
    clave: "dental",
    singular: "consultorio dental",
    plural: "consultorios dentales",
    scian: ["621211", "621212"],
    overture: ["dental_clinic", "general_dentistry", "dentist", "orthodontist", "cosmetic_dentist", "pediatric_dentist", "endodontist", "oral_surgeon", "periodontist", "prosthodontist"],
    busquedas: ["dentista", "ortodoncia"],
    servicio: "tratamiento",
    claves: ["ortodoncia", "brackets", "alineadores", "endodoncia", "implante", "blanqueamiento", "limpieza", "profilaxis", "carillas", "coronas", "periodoncia", "odontopediatr", "prótesis", "protesis", "extracci", "resina", "diseño de sonrisa", "bruxismo", "muelas del juicio"],
    salud: true,
  },
  {
    clave: "veterinaria",
    femenino: true,
    singular: "veterinaria",
    plural: "veterinarias",
    scian: ["541941", "541942"],
    overture: ["veterinarian", "emergency_pet_hospital", "animal_hospital", "pet_hospital"],
    busquedas: ["veterinaria", "veterinario"],
    servicio: "servicio",
    claves: ["consulta", "vacuna", "esteriliza", "cirug", "desparasit", "estética canina", "estetica canina", "hospitaliza", "rayos x", "ultrasonido", "laboratorio", "urgencia", "pensión", "pension", "baño", "grooming"],
    salud: true,
  },
  {
    clave: "medico",
    singular: "consultorio médico",
    plural: "consultorios médicos",
    scian: ["621111", "621112", "621113", "621114", "621115", "621116"],
    overture: ["doctors_office", "family_practice", "internal_medicine", "pediatrician", "obstetrics_and_gynecology", "dermatologist", "cardiologist", "orthopedist", "ophthalmologist", "urologist", "gastroenterologist", "neurologist", "endocrinologist", "general_practitioner", "otolaryngologist", "allergist", "pulmonologist", "rheumatologist", "oncologist", "nephrologist"],
    busquedas: ["médico", "doctor"],
    servicio: "servicio",
    claves: ["consulta", "pediatr", "ginecolog", "cardiolog", "dermatolog", "medicina general", "check up", "ultrasonido", "especialidad", "cirug", "chequeo"],
    salud: true,
  },
  {
    clave: "psicologia",
    singular: "consultorio de psicología",
    plural: "consultorios de psicología",
    scian: ["621331", "621332"],
    overture: ["psychologist", "psychotherapist", "behavioral_or_mental_health_clinic", "counseling_and_mental_health", "psychiatrist"],
    busquedas: ["psicólogo", "terapia"],
    servicio: "servicio",
    claves: ["terapia", "pareja", "ansiedad", "depresi", "infantil", "adolescente", "familiar", "individual", "psicolog"],
    salud: true,
  },
  {
    clave: "nutricion",
    singular: "consultorio de nutrición",
    plural: "consultorios de nutrición",
    scian: ["621391", "621392"],
    overture: ["nutritionist", "dietitian"],
    busquedas: ["nutriólogo", "nutrióloga"],
    servicio: "servicio",
    claves: ["plan de alimentación", "bajar de peso", "nutrici", "deportiv", "consulta", "dieta"],
    salud: true,
  },
  {
    clave: "terapia",
    singular: "consultorio de terapia física",
    plural: "consultorios de terapia física",
    scian: ["621311", "621312", "621341", "621342"],
    overture: ["physical_therapy", "chiropractor", "occupational_therapy", "speech_therapist", "rehabilitation_center"],
    busquedas: ["fisioterapia", "quiropráctico"],
    servicio: "tratamiento",
    claves: ["fisioterapia", "rehabilita", "quiropr", "masaje", "lesi", "terapia", "columna"],
    salud: true,
  },
  {
    clave: "optica",
    femenino: true,
    singular: "óptica",
    plural: "ópticas",
    scian: ["621320"],
    overture: ["optometrist", "eyewear_store", "eye_care_clinic"],
    busquedas: ["óptica", "optometrista"],
    servicio: "servicio",
    claves: ["examen de la vista", "lentes", "armazones", "graduaci", "contacto", "optometr"],
    salud: true,
  },
  {
    clave: "laboratorio",
    singular: "laboratorio clínico",
    plural: "laboratorios clínicos",
    scian: ["621511", "621512"],
    overture: ["laboratory_testing", "medical_laboratory", "diagnostic_imaging", "diagnostics_imaging_or_lab_service"],
    busquedas: ["laboratorio clínico", "análisis clínicos"],
    servicio: "servicio",
    claves: ["análisis", "analisis", "estudios", "química sanguínea", "quimica sanguinea", "biometría", "biometria", "prueba", "perfil"],
    salud: true,
  },
  {
    clave: "belleza",
    singular: "salón de belleza",
    plural: "salones de belleza",
    scian: ["812110"],
    overture: ["beauty_salon", "hair_salon", "nail_salon", "barber", "eyelash_service", "makeup_artist", "waxing", "hair_removal", "eyebrow_service", "tanning_salon"],
    busquedas: ["salón de belleza", "estética", "barbería"],
    servicio: "servicio",
    claves: ["corte", "tinte", "uñas", "unas", "pestañas", "pestanas", "maquillaje", "peinado", "keratina", "depilaci", "barba", "manicure", "pedicure"],
    salud: false,
  },
  {
    clave: "spa",
    singular: "spa",
    plural: "spas",
    scian: [],
    overture: ["spa", "day_spa", "massage", "massage_therapy", "medical_spa"],
    busquedas: ["spa", "masajes"],
    servicio: "servicio",
    claves: ["masaje", "facial", "corporal", "relajante", "piedras", "paquete", "tratamiento"],
    salud: false,
  },
  {
    clave: "gimnasio",
    singular: "gimnasio",
    plural: "gimnasios",
    scian: ["713943", "713944"],
    overture: ["gym", "fitness_trainer", "boxing_gym", "yoga_studio", "pilates_studio", "martial_arts_club", "crossfit_gym"],
    busquedas: ["gimnasio", "gym"],
    servicio: "servicio",
    claves: ["membresía", "membresia", "clases", "crossfit", "spinning", "yoga", "pilates", "entrenador", "funcional", "zumba", "box"],
    salud: false,
  },
  {
    clave: "taller",
    singular: "taller mecánico",
    plural: "talleres mecánicos",
    scian: ["811111", "811112", "811113", "811114", "811115", "811116", "811119", "811121", "811122", "811129", "811199"],
    overture: ["automotive_repair", "auto_body_shop", "car_repair", "auto_glass_service", "tire_shop", "transmission_repair", "brake_service", "oil_change_station"],
    busquedas: ["taller mecánico", "hojalatería"],
    servicio: "servicio",
    claves: ["afinaci", "frenos", "suspensi", "hojalater", "pintura", "diagnóstico", "diagnostico", "transmisi", "aceite", "clutch", "alineaci"],
    salud: false,
  },
  {
    clave: "autolavado",
    singular: "autolavado",
    plural: "autolavados",
    scian: ["811192"],
    overture: ["car_wash", "auto_detailing"],
    busquedas: ["autolavado", "lavado de autos"],
    servicio: "servicio",
    claves: ["lavado", "encerado", "detallado", "pulido", "interiores"],
    salud: false,
  },
  {
    clave: "abogados",
    singular: "despacho de abogados",
    plural: "despachos de abogados",
    scian: ["541110", "541120", "541190"],
    overture: ["attorney_or_law_firm", "lawyer", "notary_public", "legal_services", "divorce_and_family_attorney", "criminal_defense_law"],
    busquedas: ["abogado", "notaría"],
    servicio: "servicio",
    claves: ["divorcio", "penal", "civil", "familiar", "laboral", "mercantil", "amparo", "testamento", "asesoría", "asesoria"],
    salud: false,
  },
  {
    clave: "contadores",
    singular: "despacho contable",
    plural: "despachos contables",
    scian: ["541211"],
    overture: ["accountant", "tax_services", "bookkeeper", "certified_public_accountant"],
    busquedas: ["contador", "contabilidad"],
    servicio: "servicio",
    claves: ["declaraci", "contabilidad", "nómina", "nomina", "impuestos", "facturaci", "auditor", "fiscal"],
    salud: false,
  },
  {
    clave: "inmobiliaria",
    femenino: true,
    singular: "inmobiliaria",
    plural: "inmobiliarias",
    scian: ["531311", "531319", "531210"],
    overture: ["real_estate_service", "real_estate_agent", "real_estate_agency", "property_management"],
    busquedas: ["inmobiliaria", "casas en venta"],
    servicio: "servicio",
    claves: ["venta", "renta", "casa", "departamento", "terreno", "propiedad", "avalúo", "avaluo"],
    salud: false,
  },
  {
    clave: "escuela",
    femenino: true,
    singular: "escuela",
    plural: "escuelas",
    scian: ["611611", "611621", "611631", "611691", "611698"],
    overture: ["language_school", "art_school", "music_school", "dance_school", "specialty_school", "tutoring_center", "driving_school", "cooking_school"],
    busquedas: ["escuela de inglés", "clases"],
    servicio: "servicio",
    claves: ["curso", "clases", "inscripci", "niveles", "horarios", "taller", "diplomado"],
    salud: false,
  },
  {
    clave: "guarderia",
    femenino: true,
    singular: "guardería",
    plural: "guarderías",
    scian: ["624411", "624412"],
    overture: ["child_care_and_day_care", "preschool"],
    busquedas: ["guardería", "estancia infantil"],
    servicio: "servicio",
    claves: ["inscripci", "horario", "maternal", "lactantes", "preescolar", "estimulación", "estimulacion"],
    salud: false,
  },
  {
    clave: "hotel",
    singular: "hotel",
    plural: "hoteles",
    scian: ["721111", "721112", "721113", "721190", "721311"],
    overture: ["hotel", "motel", "bed_and_breakfast", "hostel", "resort", "lodging", "inn"],
    busquedas: ["hotel", "hospedaje"],
    servicio: "servicio",
    claves: ["habitaci", "suite", "reserva", "tarifa", "desayuno", "alberca", "estacionamiento"],
    salud: false,
  },
  {
    clave: "restaurante",
    singular: "restaurante",
    plural: "restaurantes",
    scian: ["722511", "722512", "722513", "722514", "722516", "722517", "722518", "722519"],
    overture: ["restaurant", "fast_food_restaurant", "casual_eatery", "food_truck_stand"],
    busquedas: ["restaurante", "comida"],
    servicio: "platillo",
    claves: ["menú", "menu", "carta", "platillo", "desayuno", "comida", "cena", "promoci", "a domicilio"],
    salud: false,
  },
  {
    clave: "cafeteria",
    femenino: true,
    singular: "cafetería",
    plural: "cafeterías",
    scian: ["722515"],
    overture: ["cafe", "coffee_shop", "tea_room", "dessert_shop", "ice_cream_shop", "bakery", "juice_bar"],
    busquedas: ["cafetería", "café"],
    servicio: "platillo",
    claves: ["menú", "menu", "café", "cafe", "postre", "pastel", "bebida", "desayuno"],
    salud: false,
  },
  {
    clave: "bar",
    singular: "bar",
    plural: "bares",
    scian: ["722412"],
    overture: ["bar", "cocktail_bar", "pub", "sports_bar", "wine_bar", "beer_bar", "night_club"],
    busquedas: ["bar", "antro"],
    servicio: "platillo",
    claves: ["menú", "menu", "cocteles", "cerveza", "promoci", "evento", "música", "musica"],
    salud: false,
  },
  {
    clave: "farmacia",
    femenino: true,
    singular: "farmacia",
    plural: "farmacias",
    scian: ["464111", "464112"],
    overture: ["pharmacy", "drugstore"],
    busquedas: ["farmacia"],
    servicio: "servicio",
    claves: ["medicamento", "consultorio", "a domicilio", "genéricos", "genericos", "promoci"],
    salud: true,
  },
  {
    clave: "fotografia",
    singular: "estudio de fotografía",
    plural: "estudios de fotografía",
    scian: ["541920"],
    overture: ["photographer", "photography_store_and_services", "videographer", "event_photography"],
    busquedas: ["fotógrafo", "fotografía"],
    servicio: "servicio",
    claves: ["boda", "xv", "sesión", "sesion", "paquete", "retrato", "video", "evento"],
    salud: false,
  },
  {
    clave: "eventos",
    singular: "salón de eventos",
    plural: "salones de eventos",
    scian: ["531113", "561920"],
    overture: ["party_and_event_planning", "event_venue", "wedding_planning", "banquet_hall", "party_supply_rental"],
    busquedas: ["salón de eventos", "eventos"],
    servicio: "servicio",
    claves: ["boda", "xv", "banquete", "paquete", "capacidad", "renta", "evento"],
    salud: false,
  },
  {
    clave: "marketing",
    femenino: true,
    singular: "agencia de marketing",
    plural: "agencias de marketing",
    scian: ["541810", "541430", "541890"],
    overture: ["advertising_agency", "marketing_agency", "graphic_designer", "web_designer", "social_media_agency"],
    busquedas: ["agencia de marketing", "diseño gráfico"],
    servicio: "servicio",
    claves: ["redes sociales", "diseño", "diseno", "branding", "página web", "pagina web", "publicidad", "campaña", "campana"],
    salud: false,
  },
];

const PORSCIAN = new Map(FAMILIAS.flatMap((f) => f.scian.map((c) => [c, f.clave] as [string, string])));
const PORCATEGORIA = new Map(FAMILIAS.flatMap((f) => f.overture.map((c) => [c, f.clave] as [string, string])));

// Familia de un lugar de datos abiertos; si no está mapeada, su propia categoría.
export function familiaDe(source: string, categoria: string | null | undefined, categoriaAmplia?: string | null): string {
  const c = (categoria ?? "").trim();
  if (source === "denue") return PORSCIAN.get(c) ?? `scian:${c}`;
  if (PORCATEGORIA.has(c)) return PORCATEGORIA.get(c)!;
  if (c.endsWith("_restaurant")) return "restaurante";
  if (categoriaAmplia && PORCATEGORIA.has(categoriaAmplia)) return PORCATEGORIA.get(categoriaAmplia)!;
  return `ov:${c || categoriaAmplia || "sin_categoria"}`;
}

export function familia(clave: string | null | undefined): Familia | null {
  return FAMILIAS.find((f) => f.clave === clave) ?? null;
}

// Palabras para textos del informe cuando el giro no está en el catálogo.
export function nombresDe(clave: string | null | undefined, etiqueta?: string | null) {
  const f = familia(clave);
  if (f) {
    const fem = Boolean(f.femenino);
    return { singular: f.singular, plural: f.plural, salud: f.salud, servicio: f.servicio, busquedas: f.busquedas, claves: f.claves, los: fem ? "las" : "los", cercanos: fem ? "cercanas" : "cercanos" };
  }
  return {
    singular: etiqueta ? etiqueta.toLowerCase() : "negocio",
    plural: "negocios del mismo giro",
    los: "los",
    cercanos: "cercanos",
    salud: false,
    servicio: "servicio" as const,
    busquedas: etiqueta ? [etiqueta.toLowerCase().split(/\s+/).slice(0, 3).join(" ")] : [],
    claves: ["servicio", "producto", "menú", "menu", "catálogo", "catalogo", "paquete", "tratamiento", "precio"],
  };
}

// Categoría de Overture a texto legible ("veterinarian" → "veterinarian"; se muestra tal cual si no hay familia).
export const legible = (c: string | null | undefined) => (c ?? "").replace(/_/g, " ");
