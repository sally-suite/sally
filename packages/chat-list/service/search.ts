import { search as searchTemplate } from './templates';
import { search as searchFormat } from './format';
import { search as searchChart } from './chart';
export const search = (input: string) => {
  const searchs = [searchTemplate, searchFormat, searchChart];
  const list = searchs.reduce((pre, cur) => {
    return pre.concat(cur(input));
  }, []);
  return list.sort((a, b) => {
    return b.weight - a.weight;
  });
};
