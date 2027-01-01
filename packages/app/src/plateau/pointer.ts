// Valeurs des gestes de pointeur, partagées par le plan et la palette.

// HYPOTHÈSE DE L'INTERFACE : distance, en pixels, à partir de laquelle un appui devient un
// glisser. En dessous, c'est un clic. La valeur ne vient ni du PRD ni d'une norme : elle absorbe
// le tremblement d'une main sur une souris ou un trackpad (contrat du lot L2, partie 9.3,
// point 28).
export const DRAG_THRESHOLD_PX = 4;
