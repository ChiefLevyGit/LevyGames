// פונקציה לכל visual.kind. draw(q, false) = מסך השאלה (בלי לגלות את התשובה), draw(q, true) = ההסבר.
import { balance, column, digits, hops, numberline, plain } from './numbers.js?v=3';
import { array, groups, polygon, triSides } from './shapes.js?v=3';
import { story } from './story.js?v=3';

const KINDS = { plain, column, digits, numberline, hops, balance, array, groups, polygon, 'tri-sides': triSides, story };

export function draw(q, solved) {
  return (KINDS[q.visual?.kind] || plain)(q, solved);
}
