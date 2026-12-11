declare module 'smiles-drawer' {
  const SmilesDrawer: {
    parse(source:string,ok:(tree:unknown)=>void,fail:(error:unknown)=>void):void;
    SvgDrawer:new (options:{width:number;height:number;compactDrawing?:boolean;fontSizeLarge?:number;isomeric?:boolean})=>{draw(tree:unknown,svg:SVGSVGElement,theme:string):void};
  };
  export default SmilesDrawer;
}
