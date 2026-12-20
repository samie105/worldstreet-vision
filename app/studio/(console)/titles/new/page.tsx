import { StudioTitleDetailsForm } from "@/components/studio/title-details-form"
import { Panel } from "@/components/marketplace/form"

export default function NewStudioTitlePage() {
  return (
    <Panel
      title="Add a film"
      description="Start with the details. You'll upload the film and set its price on the next screen."
      className="max-w-3xl"
    >
      <StudioTitleDetailsForm />
    </Panel>
  )
}
