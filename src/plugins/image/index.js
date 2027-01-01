// @ts-check
import { tryBeginTask } from '@shelamkoff/rector-model/plugins/shared/tryBeginTask.js'
import { applyImageStyles } from '@shelamkoff/rector-model/shared/imageStyles.js'
import { reportWarning } from '@shelamkoff/rector-model/shared/invokeObserver.js'
import { mediaLabel } from '@shelamkoff/rector-model/shared/mediaLabel.js'
import { escapeHtml } from '@shelamkoff/rector-model/shared/sanitize/escapeHtml.js'
import { sourcePluginOptions } from '@shelamkoff/rector-model/plugins/shared/configRecords.js'
import { setSanitizedHtml, setSafeUrlAttribute } from '@shelamkoff/rector-model/plugin-kit/index.js'
import { insertTrustedHtml, setTrustedHtml } from '@shelamkoff/rector-model/shared/sanitize/sanitizeHtml.js'
import { imageDataSchema } from '@shelamkoff/rector-model/shared/blockSchemas/image.js'
import { isRichTextEmpty } from '@shelamkoff/rector-model/shared/richTextEmpty.js'
import { retainControlFocus } from '@shelamkoff/rector-model/plugins/shared/retainControlFocus.js'
import { acceptsTextPayload, richTextFromPayload } from '@shelamkoff/rector-model/plugins/shared/textConversion.js'
import { createTextSelectionSlice } from '@shelamkoff/rector-model/plugins/shared/textSelectionSlice.js'
import { createTextClipboardSlice } from '@shelamkoff/rector-model/plugins/shared/textClipboardSlice.js'
import { sanitizeMediaUrl } from '@shelamkoff/rector-model/shared/sanitize/sanitizeUrl.js'
import { closeFileInputs, isSupportedImageFile, triggerFileInput } from '@shelamkoff/rector-model/plugins/shared/fileInput.js'
import { closeSourceEditor, openImageUrlEditor, preloadSourceEditor } from '@shelamkoff/rector-model/plugins/shared/sourceEditor.js'
import { uploadImageFile } from './remoteUpload.js'
import * as CSS from './css.js'
import { ICON, ICON_SELECT, ICON_SETTINGS, ICON_REPLACE, ICON_TRASH, ICON_UPLOAD, ICON_URL, ICON_BACK, ICON_CHEVRON_RIGHT } from './icons.js'
import { createMediaDropzone } from '@shelamkoff/rector-model/plugins/shared/mediaDropzone.js'
import { bindSettingsDropdown } from '@shelamkoff/rector-model/plugins/shared/settingsDropdown.js'

/** @import { BlockInstanceContext, BlockInstance, BlockPluginRuntime, BlockPluginRuntimeContext, ConversionCapability, DataTask, EmptyCapability, PasteCapability } from '@shelamkoff/rector-model/plugin-kit/types' */
/** @import { ImageData as ImageBlockData } from '@shelamkoff/rector-model/shared/blockDataTypes.js' */

const editorStyles=new URL('./image.css?no-inline', import.meta.url).href
const sourceEditorStyles=new URL('../shared/sourceEditor.css?no-inline', import.meta.url).href

/** @typedef {Required<ImageBlockData>} ImageRecord */
/** @typedef {{uploadFile?: ImageUpload, actions: readonly { label:string, icon?:string, handler:ImageSourceHandler }[]}} ImageSources */
/** @typedef {{url:string,alt?:string}} ImageSourceResult */
/** @typedef {(file:File,context:{signal:AbortSignal})=>Promise<ImageSourceResult>} ImageUpload */
/** @typedef {(context:{signal:AbortSignal})=>Promise<ImageSourceResult|null>} ImageSourceHandler */

/** Resolve local-file code only when the existing source task requests it.
 * @param {ImageUpload | undefined} uploadFile
 * @param {File} file
 * @param {(result:ImageSourceResult)=>void} onResolve
 * @param {AbortSignal} signal
 * @param {Document} ownerDocument
 * @returns {Promise<void>}
 */
async function resolveImageFile(uploadFile,file,onResolve,signal,ownerDocument){
  if(signal.aborted)return
  if(uploadFile)return uploadImageFile(uploadFile,file,onResolve,signal,ownerDocument)
  let module
  try{module=await import('./uploader.js')}
  catch{return}
  return new module.ImageUploader({}).handle(file,onResolve,signal,ownerDocument)
}


/** @param {Document} document @param {string} className */
function imagePart(document, className) {
  const part = document.createElement('div')
  part.className = className
  return part
}

/**
 * @param {BlockInstanceContext<ImageRecord>} context
 * @param {BlockPluginRuntimeContext} runtimeContext
 * @param {ImageRecord} data
 * @param {AbortSignal} signal
 * @param {HTMLElement} focusOwner
 */
function renderImageSettings(context, runtimeContext, data, signal, focusOwner) {
  const document = context.ownerDocument
  /** @param {string} key @param {string} fallback */
  const text = (key, fallback) => runtimeContext.t(key, fallback)
  const root = imagePart(document, CSS.styleForm)
  // The same form is regenerated during both settings changes and block
  // projection. Old inputs may no longer authorize canonical mutations.
  const AbortControllerCtor=document.defaultView?.AbortController??AbortController
  /** @type {AbortController | null} */
  let fieldsController=null
  signal.addEventListener('abort',()=>fieldsController?.abort(),{once:true})
  /** @type {typeof context.updateData} */
  const commit=producer=>{
    if(signal.aborted)return
    context.updateData(producer)
    if(!signal.aborted)render()
  }
  /** @param {string} label @param {HTMLElement} control */
  const row=(label,control)=>{
    const wrapper=document.createElement('label')
    wrapper.className=CSS.styleLabel
    const text=document.createElement('span')
    text.textContent=label
    wrapper.append(text,control)
    return wrapper
  }
  /** @param {string} title @param {HTMLElement[][]} rows */
  const group=(title,rows)=>{
    const element = imagePart(document, CSS.styleGroup)
    const heading = imagePart(document, CSS.styleGroupTitle)
    heading.textContent=title
    element.appendChild(heading)
    for(const fields of rows){
      const line = imagePart(document, CSS.styleRow)
      line.append(...fields)
      element.appendChild(line)
    }
    return element
  }
  /** @param {HTMLInputElement | HTMLSelectElement} element @param {() => void} onChange */
  const listenChange=(element,onChange)=>{
    element.addEventListener('change',()=>retainControlFocus(focusOwner,onChange,element),
      {signal:fieldsController?.signal})
  }
  /** @param {string} key @param {HTMLInputElement | HTMLSelectElement} element */
  const bindStyle = (key, element) => {
    listenChange(element, () => {
      const value = element.value.trim()
      commit(current => {
        const styles = { ...current.styles }
        if (value) styles[key] = value
        else delete styles[key]
        return { ...current, styles }
      })
    })
    return element
  }

  const render = () => {
    fieldsController?.abort()
    if (signal.aborted) return
    fieldsController = new AbortControllerCtor()
    const styles = data.styles ?? {}
    root.replaceChildren()

    /**
     * @param {'expanded' | 'withBackground' | 'withBorder'} key
     * @param {string} label
     * @param {string} fallback
     */
    const toggle = (key, label, fallback) => {
      const title = text(label, fallback)
      const element = document.createElement('input')
      element.type = 'checkbox'
      element.checked = data[key] === true
      element.className = 'oe-switch ' + CSS.switchControl + (element.checked ? ' ' + CSS.switchActive : '')
      listenChange(element, () => {
        const value = element.checked
        commit(current => ({ ...current, [key]: value }))
      })
      return row(title, element)
    }
    /**
     * @param {string} key
     * @param {string} label
     * @param {string} fallback
     * @param {{type?:string, disabled?:boolean}} [options]
     */
    const styleInput = (key, label, fallback, { type = 'text', disabled = false } = {}) => {
      const value = styles[key] ?? ''
      const title = text(label, fallback)
      const element = document.createElement('input')
      element.type = type
      element.disabled = disabled
      element.className = type === 'color' ? CSS.styleColor : CSS.styleInput
      element.value = type === 'color' ? value || '#000000' : value
      return row(title, bindStyle(key, element))
    }
    /**
     * @param {string} key
     * @param {string} label
     * @param {string} fallback
     * @param {readonly string[]} values
     */
    const styleSelect = (key, label, fallback, values) => {
      const title = text(label, fallback)
      const element = document.createElement('select')
      element.className = CSS.styleInput
      for (const item of values) {
        const option = document.createElement('option')
        option.value = item
        option.textContent = text('value.' + (item || 'none'), item || 'None')
        option.selected = item === (styles[key] ?? '')
        element.appendChild(option)
      }
      return row(title, bindStyle(key, element))
    }
    const widthOptions={disabled:data.expanded===true}
    const colorOptions={type:'color'}

    const toggles = imagePart(document, CSS.switchRow)
    toggles.append(
      toggle('expanded','expand','Expanded'),
      toggle('withBackground','background','Background'),
      toggle('withBorder','border','Border'),
    )
    root.appendChild(toggles)

    root.appendChild(group(text('dimensions','Dimensions'),[
      [styleInput('width','width','Width',widthOptions),styleInput('height','height','Height')],
      [styleInput('minWidth','minWidth','Min width',widthOptions),styleInput('minHeight','minHeight','Min height')],
      [styleInput('maxWidth','maxWidth','Max width',widthOptions),styleInput('maxHeight','maxHeight','Max height')],
    ]))

    root.appendChild(group(text('display','Display'),[
      [styleSelect('objectFit','fit','Fit',['','none','cover','contain','fill','scale-down'])],
      [styleInput('objectPosition','position','Position')],
      [styleInput('backgroundColor','color','Background color',colorOptions)],
      [styleSelect('borderStyle','border','Border style',['','none','solid','dashed'])],
      [styleInput('borderColor','color','Border color',colorOptions)],
      [styleInput('borderWidth','width','Border width')],
      [styleInput('borderRadius','radius','Border radius')],
    ]))
  }

  render()
  return root
}

/**
 * Create an immutable Image block definition with optional upload/source actions and stylesheet configuration.
 * @param {{uploadFile?:ImageUpload,actions?:Array<{icon?:string,label:string,handler:ImageSourceHandler}>,injectStyles?:boolean,css?:string}} [config]
 * @returns {import('@shelamkoff/rector-model/plugin-kit/types').BlockPluginDefinition<any>}
 */
export function createImagePlugin(config={}){
  if(!config||typeof config!=='object'||Array.isArray(config))throw new TypeError('Image configuration must be an object')
  const { snapshot, styles } = sourcePluginOptions(config, [editorStyles, sourceEditorStyles])

  const capabilities=Object.freeze({
    selectionSlice:createTextSelectionSlice(imageDataSchema),
    clipboard:createTextClipboardSlice(imageDataSchema),
    empty:Object.freeze(/** @satisfies {EmptyCapability<Required<ImageBlockData>>} */ ({
      isEmpty:(data,context)=>!data.file.url&&isRichTextEmpty(data.caption,context),
    })),
    conversion:Object.freeze(/** @satisfies {ConversionCapability<Required<ImageBlockData>>} */ ({
      selectionMode:'single',
      export:data=>({kind:'rich-text',data:{text:data.caption}}),
      canImport:acceptsTextPayload,
      import(payload){
        return {...imageDataSchema.createDefault(),caption:richTextFromPayload(payload)}
      },
    })),
    paste:Object.freeze(/** @satisfies {PasteCapability<Required<ImageBlockData>>} */ ({
      accepts(input){
        if(input.kind==='file')return isSupportedImageFile(input.file)
        return input.kind==='text'&&/^https?:\/\/\S+\.(?:gif|jpe?g|png|svg|webp)(?:\?\S*)?$/i.test(input.text)
      },
      async resolve(input,context){
        if(input.kind==='text'){
          const url=sanitizeMediaUrl(input.text)
          return url?{kind:/** @type {'block'} */('block'),data:{...imageDataSchema.createDefault(),file:{url}}}:null
        }
        if(input.kind!=='file'||!isSupportedImageFile(input.file))return null
        const box={value:/** @type {ImageSourceResult|null} */(null)}
        await resolveImageFile(snapshot.uploadFile,input.file,value=>{box.value=value},context.signal,context.ownerDocument)
        const result=box.value
        if(context.signal.aborted||!result||!result.url)return null
        const alt=result.alt
        return {
          kind:/** @type {'block'} */('block'),
          data:{
            ...imageDataSchema.createDefault(),
            file:{url:result.url},
            caption:typeof alt==='string'?escapeHtml(alt):'',
          },
        }
      },
    })),
  })

  return Object.freeze({
    type:'image',
    label:Object.freeze({key:'title',fallback:'Image'}),
    icon:ICON,
    styles,
    schema:imageDataSchema,
    capabilities,
    /**
     * @param {BlockPluginRuntimeContext} runtimeContext
     * @returns {BlockPluginRuntime<Required<ImageBlockData>>}
     */
    setup(runtimeContext){
      let destroyed=false
      return {
        create(initial,context){
          if(destroyed)throw new Error('Image runtime is destroyed')
          return createImageBlock(initial,context,runtimeContext,snapshot)
        },
        destroy(){destroyed=true},
      }
    },
  })
}

/** @param {Readonly<ImageRecord>} data */
function copyImage(data){
  return {...data,file:{...data.file},styles:{...data.styles}}
}

/**
 * @param {Readonly<ImageRecord>} initial
 * @param {BlockInstanceContext<ImageRecord>} context
 * @param {BlockPluginRuntimeContext} runtimeContext
 * @param {ImageSources} snapshot
 * @returns {BlockInstance<ImageRecord>}
 */
function createImageBlock(initial,context,runtimeContext,snapshot){
  const document=context.ownerDocument
  const wrapper = imagePart(document, CSS.wrapper)
  wrapper.contentEditable='false'
  wrapper.tabIndex=-1

  let dead = false
  const sources = createImageSources(wrapper, context, runtimeContext, snapshot, () => readOnly || context.isReadOnly(), () => dead)
  const { image, caption, container, empty, panel, show } = createImageView(wrapper, context.signal, runtimeContext, sources)
  let data = copyImage(initial)
  let readOnly = context.isReadOnly()
  /** @type {AbortController | null} */
  let settingsController=null
  context.signal.addEventListener('abort',()=>settingsController?.abort(),{once:true})

  const ownsCaptionImage=()=>!dead&&!context.signal.aborted&&caption.parentNode===container
    &&image.parentNode===container&&container.parentNode===wrapper
  const updateAlternativeText=()=>{
    if(!ownsCaptionImage())return
    const alt=mediaLabel(caption).trim()
    if(ownsCaptionImage())image.alt=alt
  }
  /**
   * @param {Readonly<Required<ImageBlockData>>} next
   * @param {Readonly<Required<ImageBlockData>>} [previousCanonical]
   */
  const project=(next,previousCanonical)=>{
    if(data.file.url!==next.file.url)sources.cancelSource()
    settingsController?.abort()
    const SettingsAbortController=document.defaultView?.AbortController??AbortController
    settingsController=new SettingsAbortController()
    data=copyImage(next)
    const hasImage=!!data.file.url
    show(hasImage,readOnly)
    panel.replaceChildren(renderImageSettings(context, runtimeContext, data, settingsController.signal, wrapper))
    if(hasImage)setSafeUrlAttribute(image,'src',data.file.url,'media')
    else image.removeAttribute('src')
    if(previousCanonical?.caption!==data.caption&&caption.innerHTML!==data.caption){
      if(data.caption)setSanitizedHtml(caption,data.caption)
      else caption.textContent=''
    }
    caption.contentEditable=!readOnly&&hasImage?'true':'false'
    updateAlternativeText()
    wrapper.classList.toggle(CSS.withBorder, data.withBorder)
    wrapper.classList.toggle(CSS.expanded, data.expanded)
    wrapper.classList.toggle(CSS.withBackground, data.withBackground)
    image.style.cssText = ''
    container.style.cssText = ''
    applyImageStyles(image, container, data)
  }
  preloadSourceEditor(wrapper,context.signal,['url'])
  project(data)

  return {
    element:wrapper,
    read:()=>({...copyImage(data),caption:caption.innerHTML.trim()}),
    update(next,previousCanonical){if(!dead)project(next,previousCanonical)},
    editableFields:()=>data.file.url?Object.freeze([Object.freeze({key:'caption',element:caption,mode:/** @type {'rich-text'} */('rich-text')})]):Object.freeze([]),
    afterProjection(field){
      if(field.key!=='caption'||field.element!==caption||field.mode!=='rich-text')return
      updateAlternativeText()
    },
    setReadOnly(value){
      readOnly=value
      if(readOnly){
        closeFileInputs(context.signal)
        closeSourceEditor(wrapper)
        sources.cancelSource()
      }
      // Native source input can commit a newer caption without an
      // instance.update() while the browser caret remains mounted.
      const canonical=context.getData()
      project(canonical,canonical)
    },
    focus(){if(!dead&&!readOnly)(data.file.url?caption:empty.querySelector('button'))?.focus()},
    destroy(){
      dead=true
      settingsController?.abort()
      sources.cancelSource()
    },
  }
}

/**
 * @param {HTMLElement} wrapper
 * @param {BlockInstanceContext<ImageRecord>} context
 * @param {BlockPluginRuntimeContext} runtimeContext
 * @param {ImageSources} snapshot
 * @param {()=>boolean} isReadOnly
 * @param {()=>boolean} isDead
 */
function createImageSources(wrapper,context,runtimeContext,snapshot,isReadOnly,isDead){
  const document=context.ownerDocument
  /** @typedef {DataTask<Required<ImageBlockData>>} ImageTask */
  /** @type {ImageTask | null} */
  let currentTask=null
  let sourceVersion=0
  const cancelSource=()=>{
    const version=++sourceVersion
    const task=currentTask
    // Retire presentation ownership before abort callbacks can start
    // a successor request. A retired promise may settle much later.
    currentTask=null
    wrapper.classList.remove(CSS.loading)
    task?.cancel()
    return version
  }
  /** @param {Parameters<typeof context.updateData>[0]} producer */
  const replaceSource=producer=>{
    if(isDead()||isReadOnly()||context.signal.aborted)return
    const version=cancelSource()
    // An abort listener can start or even finish a newer source change.
    if(version!==sourceVersion||isDead()||isReadOnly()||context.signal.aborted)return
    retainControlFocus(wrapper,()=>context.updateData(producer))
  }
  const beginTask=()=>{
    if(context.isReadOnly())return null
    const previous=currentTask
    const task=tryBeginTask(context)
    if(!task)return null
    sourceVersion++
    currentTask=task
    // Canceling the preceding request may synchronously start a newer
    // one through an application's abort listener.
    previous?.cancel()
    if(currentTask!==task||task.signal.aborted)return null
    wrapper.classList.add(CSS.loading)
    return task
  }
  /** @param {ImageTask} task */
  const finishTask=task=>{
    if(currentTask===task)cancelSource()
    else task.cancel()
  }
  /** @param {ImageTask} task */
  const ownsTask=task=>!isDead()&&!isReadOnly()&&!task.signal.aborted&&currentTask===task
  /** @param {ImageTask} task @param {ImageSourceResult | null} result */
  const finishSource=(task,result)=>{
    if(!ownsTask(task))return false
    const url=sanitizeMediaUrl(result?.url??'')
    if(!url||task.signal.aborted||currentTask!==task)return false
    const alt=context.getData().caption?undefined:result?.alt
    const sourceCaption=typeof alt==='string'?escapeHtml(alt):''
    return retainControlFocus(wrapper,()=>{
      // The accepted file will project synchronously. Its own URL
      // change must not cancel this successful task.
      if(!ownsTask(task))return false
      currentTask=null
      wrapper.classList.remove(CSS.loading)
      return task.commit(current=>({
        ...current,
        file:{url},
        caption:current.caption||sourceCaption,
      }))
    })
  }
  /** @param {typeof snapshot.actions[number]} action */
  const runCustomAction=async action=>{
    if(isReadOnly()||isDead())return
    const task=beginTask()
    if(!task)return
    try{
      const result=await action.handler({signal:task.signal})
      finishSource(task,result)
    }catch(error){
      if(!task.signal.aborted)reportWarning('[Image] Source action failed',error)
    }finally{
      finishTask(task)
    }
  }
  /** @param {File} file */
  const uploadFile=async file=>{
    if(isReadOnly()||!isSupportedImageFile(file))return
    const task=beginTask()
    if(!task)return
    try{
      await resolveImageFile(snapshot.uploadFile,file,result=>finishSource(task,result),task.signal,document)
    }finally{
      finishTask(task)
    }
  }
  const chooseFile=()=>{
    if(isReadOnly())return
    triggerFileInput({
      ownerDocument:document,
      accept:'image/*',
      signal:context.signal,
      onFiles:files=>{if(files[0])void uploadFile(files[0])},
    })
  }
  const openUrl=()=>{
    if(isReadOnly())return
    openImageUrlEditor(wrapper, context.signal, runtimeContext, 'Invalid image URL',
      url => replaceSource(current => ({ ...current, file: { url } })))
  }

  const remove=()=>replaceSource(()=>imageDataSchema.createDefault())
  wrapper.addEventListener('dragover',event=>{
    if(isReadOnly()||!event.dataTransfer?.types.includes('Files'))return
    event.preventDefault()
    event.dataTransfer.dropEffect='copy'
  },{signal:context.signal})
  wrapper.addEventListener('drop',event=>{
    const file=[...(event.dataTransfer?.files??[])].find(isSupportedImageFile)
    if(isReadOnly()||!file)return
    event.preventDefault();event.stopPropagation()
    void uploadFile(file)
  },{signal:context.signal})
  return {
    actions:snapshot.actions.map(action=>({...action,onSelect:()=>void runCustomAction(action)})),
    chooseFile,openUrl,remove,cancelSource,
  }
}

/**
 * @param {HTMLElement} wrapper
 * @param {AbortSignal} signal
 * @param {BlockPluginRuntimeContext} runtimeContext
 * @param {ReturnType<typeof createImageSources>} sources
 */
function createImageView(wrapper,signal,runtimeContext,sources){
  const document=wrapper.ownerDocument
  const image=document.createElement('img')
  image.className=CSS.image
  const caption = imagePart(document, CSS.caption)
  caption.dataset.placeholder=runtimeContext.t('caption','Caption')

  const empty=createMediaDropzone({ownerDocument:document,prefix:CSS.wrapper,icon:ICON_SELECT,
    uploadText:runtimeContext.t('dropzoneUpload','Upload'),afterText:runtimeContext.t('dropzoneText','an image from your device or drag and drop it here'),
    urlPrefix:runtimeContext.t('dropzoneUrlPrefix','or'),emptyText:runtimeContext.t('emptyReadonly','No image'),readOnly:false,signal,
    onUpload:sources.chooseFile,inlineActions:[{label:runtimeContext.t('dropzoneUrl','Insert by URL'),onSelect:sources.openUrl}],
    actions:sources.actions,
  })
  const emptyReadonly = imagePart(document, CSS.select)
  emptyReadonly.setAttribute('data-oe-clipboard-ignore','')
  emptyReadonly.textContent=runtimeContext.t('emptyReadonly','No image')

  const controls = imagePart(document, CSS.actions+' oe-plugin-controls')
  const mainView = imagePart(document, CSS.actionsView)
  const sourceView = imagePart(document, CSS.actionsView)
  sourceView.hidden=true
  const restoreSource=()=>{sourceView.hidden=true;mainView.hidden=false}
  const actionButton = (extraClass = '') => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = CSS.actionBtn + ' oe-plugin-action' + extraClass
    return button
  }
  /** @param {string} label @param {string} icon */
  const action=(label,icon)=>{
    const button = actionButton()
    setTrustedHtml(button,icon)
    button.append(document.createTextNode(label))
    button.addEventListener('mousedown',event=>event.preventDefault(),{signal})
    return button
  }
  /** @param {HTMLButtonElement} button @param {()=>void} select */
  const bindSource=(button,select)=>{
    button.addEventListener('click',()=>{select();restoreSource()},{signal})
    return button
  }
  const dropdown = imagePart(document, CSS.dropdown)
  const settings=action(runtimeContext.t('settings','Settings'),ICON_SETTINGS)
  settings.setAttribute('aria-haspopup','true')
  const panel = imagePart(document, CSS.dropdownPanel)
  panel.setAttribute('role','group');panel.setAttribute('aria-label',runtimeContext.t('settings','Settings'))
  dropdown.append(settings,panel)
  const closeSettings = bindSettingsDropdown(dropdown, settings, panel, { signal, openClass: CSS.dropdownOpen })
  const replace=action(runtimeContext.t('replace','Replace'),ICON_REPLACE)
  insertTrustedHtml(replace,'beforeend',ICON_CHEVRON_RIGHT)
  replace.addEventListener('click',()=>{closeSettings();mainView.hidden=true;sourceView.hidden=false},{signal})
  const back=action(runtimeContext.t('back','Back'),ICON_BACK)
  back.addEventListener('click',restoreSource,{signal})
  const upload=bindSource(action(runtimeContext.t('upload','Upload'),ICON_UPLOAD),sources.chooseFile)
  const urlButton=bindSource(action(runtimeContext.t('url','URL'),ICON_URL),sources.openUrl)
  const remove = actionButton(' oe-plugin-action--danger ' + CSS.actionBtnDanger)
  remove.setAttribute('aria-label',runtimeContext.t('delete','Delete'))
  setTrustedHtml(remove,ICON_TRASH)
  mainView.append(dropdown,replace,remove)
  sourceView.append(back,upload)
  controls.append(mainView,sourceView)

  remove.addEventListener('click',sources.remove,{signal})
  for(const item of sources.actions){
    const button = actionButton()
    if(item.icon)insertTrustedHtml(button,'afterbegin',item.icon)
    button.append(document.createTextNode(item.label))
    sourceView.appendChild(bindSource(button,item.onSelect))
  }
  sourceView.append(urlButton)

  const container = imagePart(document, CSS.imageContainer)
  container.append(image,caption)
  wrapper.append(empty,emptyReadonly,container,controls)

  /** @param {boolean} hasImage @param {boolean} readOnly */
  function show(hasImage,readOnly){
    wrapper.classList.toggle(CSS.filled,hasImage)
    empty.hidden=hasImage||readOnly
    emptyReadonly.hidden=hasImage||!readOnly
    container.hidden=!hasImage
    controls.hidden=readOnly||!hasImage
    controls.inert=readOnly
    if(readOnly||!hasImage){closeSettings();restoreSource()}
  }
  return {image,caption,container,empty,panel,show}
}
