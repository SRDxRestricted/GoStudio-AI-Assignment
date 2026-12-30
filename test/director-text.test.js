import test from 'node:test'
import assert from 'node:assert/strict'
import {renderToStaticMarkup} from 'react-dom/server'
import {formatReply} from '../app/DirectorText.js'

test('renders bold labels and inline colors for stored or new replies',()=>{
  const {content,colors}=formatReply('**Color**: Green #4CAF50 for the leaf, brown #6D4C41 for the bean, white #FFFFFF background.')
  const html=renderToStaticMarkup(content)
  assert.match(html,/<strong>Color<\/strong>:/)
  assert.deepEqual(colors,['#4CAF50','#6D4C41','#FFFFFF'])
  for(const color of colors)assert.ok(html.includes('background-color:'+color+'"></i>'+color))
  assert.ok(!html.includes('**'))
})

test('keeps exact slogans, cleans labels, and treats HTML as text',()=>{
  const {content,colors}=formatReply('"Palette": **"#abc"** and #ABC. Use "Fresh daily" <script> #12345')
  const html=renderToStaticMarkup(content)
  assert.ok(html.startsWith('<p>Palette:'))
  assert.ok(html.includes('&quot;Fresh daily&quot;'))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.deepEqual(colors,['#ABC'])
  assert.equal(html.match(/class="colorCode"/g).length,2)
})

test('renders comparisons with two to four options between paragraphs',()=>{
  for(const options of [['Forest','Clay'],['Forest','Clay','Ink'],['Forest','Clay','Ink','Ochre']]){
    const text=['Two considerations.', '| Direction | '+options.join(' | ')+' |',
      '| :--- | '+options.map(()=>'---').join(' | ')+' |',
      '| **Palette** | '+options.map(()=>'#4CAF50').join(' | ')+' |',
      '| Trade-off | '+options.map(()=>'Less contrast').join(' | ')+' |',
      'Choose Forest.'].join('\n')
    const html=renderToStaticMarkup(formatReply(text).content)
    assert.match(html,/<p>Two considerations\.<\/p><div/)
    assert.equal(html.match(/scope="col"/g).length,options.length+1)
    assert.match(html,/<th scope="row"><strong>Palette<\/strong><\/th>/)
    assert.equal(html.match(/class="colorCode"/g).length,options.length)
    assert.ok(html.endsWith('</table></div><p>Choose Forest.</p>'))
  }
})

test('supports escaped pipes and treats malformed tables and HTML as text',()=>{
  const render=text=>renderToStaticMarkup(formatReply(text).content)
  assert.match(render('Option | Copy\n--- | ---\nA | Bold \\| <script>'),/<td>Bold \| &lt;script&gt;<\/td>/)
  assert.doesNotMatch(render('A | B\n--- | ---\nmissing column'),/<table>/)
})
