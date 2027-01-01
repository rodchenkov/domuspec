# How draw.io stores a plan

Tried on 2027-01-01 with the VS Code extension Draw.io Integration 1.24.0: a plan written by hand, then edited and saved in
the editor. The saved file is `test/fixtures/saved-by-drawio.drawio.svg`. The draw.io app itself was not tried.

| Question | Answer |
| --- | --- |
| Are the IDs of shapes still there after saving? | Yes, in the drawing and as `data-cell-id` in the picture |
| Does an uncompressed drawing stay uncompressed? | No. The extension compresses it, although the file says `compressed="false"`. The picture around it stays readable text |
| Can a room that is not a rectangle be one shape with one ID? | Yes, as `mxgraph.basic.polygon` |
| Is a drawing of 15,000 units comfortable to edit? | Yes, said the person who tried it |

## The file

The attribute `content` of the SVG holds `<mxfile><diagram>…</diagram></mxfile>`. The text in `diagram` is either XML or
compressed: Base64, raw deflate, percent-encoding. Do not trust the attribute `compressed`; look at the text.

A rectangle and a polygon. `polyCoords` are fractions of the width and height:

```xml
<mxCell id="loc-bedroom" parent="layer-rooms" style="rounded=0;…" value="" vertex="1">
  <mxGeometry height="5000" width="6100" x="10000" as="geometry"/>
</mxCell>
<mxCell id="loc-hall" parent="layer-rooms" style="shape=mxgraph.basic.polygon;polyCoords=[[0,0],[1,0],…];polyline=0;…" vertex="1">
  <mxGeometry height="5900" width="7400" x="2600" y="-900" as="geometry"/>
</mxCell>
```

- `x` or `y` is left out when it is 0.
- A shape with its own data is wrapped, and the ID moves to the wrapper:
  `<object label="" note="test" id="loc-living"><mxCell parent="layer-rooms" …><mxGeometry …/></mxCell></object>`

In the picture, groups are nested: `0`, then the layer, then the shape.

```xml
<g data-cell-id="0"><g data-cell-id="layer-rooms"><g data-cell-id="loc-hall"><g><path d="M 2620 20 L …"/></g></g></g></g>
```

The picture is moved so that it starts at 0. Its coordinates are therefore not those of the drawing, but sizes are the same.

## Editing a polygon

Pulling a corner of the frame stretches the whole room, and its inner corners move in proportion. To move one corner, draw.io
has the command Edit Polygon for this shape. It was found in the code of the extension and has not been tried.
